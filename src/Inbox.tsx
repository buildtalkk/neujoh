import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Check, Clipboard, Inbox as InboxIcon, Link2, Paperclip, RotateCcw, Trash2 } from 'lucide-react'
import {Link} from 'react-router-dom'
import {deletePhotoFiles, message, photoUrls, put, remove, safeUrl, uploadInboxImage} from './data'
import type {Data, Row} from './data'

type Props = {
  owner: string
  data: Data
  busy: boolean
  action: (task:()=>Promise<void>,success:string,after?:()=>void)=>Promise<void>
}

export function Inbox({owner,data,busy,action}:Props) {
  const [link,setLink]=useState('')
  const [status,setStatus]=useState<'pending'|'done'>('pending')
  const [error,setError]=useState('')
  const [images,setImages]=useState<Record<string,string>>({})
  const draft=useRef<{id:string,files:Map<string,string>}|null>(null)
  const clipboardField=useRef<HTMLInputElement|null>(null)
  const pending=data.inbox_items.filter(item=>!item.processed_at)
  const done=data.inbox_items.filter(item=>item.processed_at)
  const items=(status==='pending'?pending:done).slice().sort((a,b)=>b.created_at.localeCompare(a.created_at))

  useEffect(()=>{
    let active=true
    const update=()=>photoUrls({...data,photos:data.inbox_images},false)
      .then(result=>{if(active)setImages(result)})
      .catch(e=>{if(active)setError(message(e))})
    void update()
    const timer=window.setInterval(update,240000)
    return ()=>{active=false;clearInterval(timer)}
  },[data])

  async function pasteLink() {
    setError('')
    try {
      const text=(await navigator.clipboard.readText()).trim()
      if(!safeUrl(text)) {
        setError('복사한 내용이 링크가 아닙니다. 글은 메모 칸에 붙여넣을 수 있습니다.')
        return
      }
      setLink(text)
    } catch {
      clipboardField.current?.focus()
      setError('링크 칸을 길게 눌러 붙여넣으세요.')
    }
  }

  function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form=e.currentTarget
    const fields=new FormData(form)
    const note=String(fields.get('note')||'').trim()
    const url=safeUrl(link.trim())
    const files=fields.getAll('images').filter((file):file is File=>file instanceof File && file.size>0)
    if(link.trim() && !url) {setError('http 또는 https로 시작하는 링크를 입력하세요.');return}
    if(!url && !note && !files.length) {setError('링크, 메모, 이미지 중 하나를 넣어주세요.');return}
    if(files.length>8) {setError('한 항목에 이미지 8장까지 저장할 수 있습니다.');return}
    const current=draft.current??={id:crypto.randomUUID(),files:new Map()}
    const old=data.inbox_items.find(item=>item.id===current.id)
    void action(async()=>{
      await put('inbox_items',[{...old,id:current.id,source_url:url||null,note:note||null}])
      for(const file of files) {
        const key=JSON.stringify([file.name,file.size,file.lastModified])
        let id=current.files.get(key)
        if(!id) {id=crypto.randomUUID();current.files.set(key,id)}
        if(data.inbox_images.some(row=>row.id===id)) continue
        await uploadInboxImage(file,owner,current.id,id)
      }
    },'임시보관함에 저장했습니다.',()=>{
      draft.current=null
      form.reset()
      setLink('')
      setStatus('pending')
    })
  }

  function toggle(item:Row) {
    const processed_at=item.processed_at?null:new Date().toISOString()
    void action(()=>put('inbox_items',[{...item,processed_at,processing_note:processed_at?item.processing_note:null}]),
      processed_at?'정리 완료로 이동했습니다.':'미처리로 되돌렸습니다.')
  }

  return <section className="inbox-page">
    <Link to="/" className="back">전체 공간</Link>
    <div className="section-head inbox-heading"><h1><InboxIcon aria-hidden="true"/> 임시보관함</h1></div>
    <p className="inbox-intro">인스타그램 링크, 캡처, 메모를 모아두세요. 나중에 Codex에 “느좋 임시보관함 정리해줘”라고 요청하면 됩니다.</p>
    <form className="form inbox-form" onSubmit={save}>
      <label htmlFor="inbox-link">링크</label>
      <div className="inbox-link-field"><input ref={clipboardField} id="inbox-link" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="인스타그램 · 지도 · 블로그 URL" maxLength={2500} value={link} onChange={e=>setLink(e.target.value)}/>
        <button type="button" onClick={()=>void pasteLink()}><Clipboard size={16}/>붙여넣기</button></div>
      <label>메모<textarea name="note" placeholder="공간 이름, 게시물에서 눈에 띈 부분 등" rows={3} maxLength={12000}/></label>
      <label className="upload inbox-upload"><span><Paperclip size={16}/>캡처 또는 사진</span><input name="images" type="file" accept="image/*" multiple/><small>최대 8장. 촬영 위치정보는 제거합니다.</small></label>
      {error&&<p role="alert" className="error">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>{busy?'저장 중':'임시 저장하기'}</button>
    </form>
    <div className="inbox-tabs" aria-label="처리 상태">
      <button aria-pressed={status==='pending'} onClick={()=>setStatus('pending')}>미처리 <span>{pending.length}</span></button>
      <button aria-pressed={status==='done'} onClick={()=>setStatus('done')}>정리 완료 <span>{done.length}</span></button>
    </div>
    {!items.length&&<div className="empty">{status==='pending'?'미처리 항목이 없습니다.':'정리 완료한 항목이 없습니다.'}</div>}
    <div className="inbox-items">
      {items.map(item=>{
        const url=safeUrl(item.source_url)
        const photos=data.inbox_images.filter(photo=>photo.item_id===item.id)
        return <article className="inbox-item" key={item.id}>
          <div className="inbox-meta"><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString('ko-KR')}</time>
            {url&&<a href={url} target="_blank" rel="noreferrer"><Link2 size={15}/>{new URL(url).hostname.replace(/^www\./,'')} <ArrowUpRight size={14}/></a>}
          </div>
          {url&&<p className="inbox-url">{url}</p>}
          {item.note&&<p className="inbox-note">{item.note}</p>}
          {photos.length>0&&<div className="inbox-images">{photos.map((photo,i)=>images[photo.path]&&<a key={photo.id} href={images[photo.path]} target="_blank" rel="noreferrer"><img alt={'첨부 이미지 '+(i+1)} src={images[photo.path]} loading="lazy"/></a>)}</div>}
          {item.processing_note&&<p className="inbox-result">{status==='pending'&&<strong>확인 필요 · </strong>}{item.processing_note}</p>}
          <div className="inbox-actions">
            <button disabled={busy} onClick={()=>toggle(item)}>{item.processed_at?<RotateCcw size={15}/>:<Check size={15}/>} {item.processed_at?'미처리로 이동':'정리 완료'}</button>
            <button className="danger" disabled={busy} onClick={()=>{
              if(confirm('이 임시 항목과 첨부 사진을 삭제할까요?')) void action(async()=>{
                await deletePhotoFiles(photos)
                await remove('inbox_items',{id:item.id})
              },'임시 항목을 삭제했습니다.')
            }}><Trash2 size={15}/> 삭제</button>
          </div>
        </article>
      })}
    </div>
  </section>
}
