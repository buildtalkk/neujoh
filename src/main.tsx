import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Camera, Grid2X2, Heart, Home, Inbox as InboxIcon, Layers3, LogOut, MapPin, Plus, Search, Settings, Trash2, X } from 'lucide-react'
import { client,demo,fetchData,seed,put,remove,setPlaceDeleted,safeUrl,uploadPhoto,photoUrls,deletePhotoFiles,makeBackup,restoreBackup,message } from './data'
import type { Data, Row } from './data'
import {Inbox} from './Inbox'
import {referenceCover} from './covers'
import '@fontsource-variable/pretendard/index.css'
import './style.css'

const viewOptions=[
  ['all','전체',Grid2X2],['favorite','즐겨찾기',Heart],['collections','컬렉션',Layers3],
] as const
const simpleFields: [string,string][] = [
  ['branch_name','지점명'],['province','시도'],['city','시군구'],['district','동네'],['address','상세주소'],['phone','전화번호'],
]
const basics: [string,string,string?][] = [
  ['branch_name','지점명'],['province','시도'],['city','시군구'],['district','동네'],['address','상세주소'],
  ['phone','전화번호','tel'],['price_range','가격대'],['opening_hours','영업시간'],['closed_days','휴무일'],
  ['reservation','예약'],['latitude','위도','number'],['longitude','경도','number'],
]
const links: [string,string][]=[['naver_map_url','네이버지도'],['kakao_map_url','카카오맵'],['google_map_url','구글지도'],['instagram_url','인스타그램'],['website_url','공식 웹사이트'],['blog_url','블로그'],['reference_url','기타 URL']]
const photoFields=(p:Row)=>p.thumbnail_path||p.path
const address=(p:Row)=>[p.province,p.city,p.district,p.address].filter(Boolean).join(' ')
const label=(rows:Row[],id:string)=>rows.find(row=>row.id===id)?.name
const norm=(text:unknown)=>String(text??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'')
const textVal=(fd:FormData,key:string)=>String(fd.get(key)||'').trim() || null
const maps=(p:Row)=>[
  safeUrl(p.naver_map_url)||'https://map.naver.com/p/search/'+encodeURIComponent(p.name+' '+address(p)),
  safeUrl(p.kakao_map_url)||'https://map.kakao.com/link/search/'+encodeURIComponent(p.name+' '+address(p)),
  safeUrl(p.google_map_url)||'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.latitude!=null && p.longitude!=null ? p.latitude+','+p.longitude : p.name+' '+address(p))
]
function IconButton({children,title,onClick,className='',type='button'}:{children:ReactNode,title:string,onClick?:()=>void,className?:string,type?:'button'|'submit'}) {
  return <button type={type} className={'iconbutton '+className} aria-label={title} title={title} onClick={onClick}>{children}</button>
}
function Field({name,title,type='text',value,required=false}:{name:string,title:string,type?:string,value?:any,required?:boolean}) {
  return <label>{title}<input name={name} type={type} required={required} defaultValue={value??''} maxLength={type==='text'?500:undefined} autoComplete={name==='email'?'username':name==='password'?'current-password':undefined}
    step={name.includes('rating')?0.5:type==='number'?'any':undefined} min={name.includes('rating')||name==='amount'?0:name==='latitude'?-90:name==='longitude'?-180:undefined} max={name.includes('rating')?5:name==='latitude'?90:name==='longitude'?180:undefined}/></label>
}
function Choice({name,title,options,value}:{name:string,title:string,options:[string,string][],value?:any}) {
  return <label>{title}<select name={name} defaultValue={String(value??'')}><option value="">선택 안 함</option>{options.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
}
const yesNo:[string,string][]=[['true','가능'],['false','불가']]
function Layout({children}:{children:ReactNode}) {
  return <div className="gate"><div className="login"><Logo/>{children}</div></div>
}
function Logo(){return <Link to="/" className="logo" aria-label="느좋 홈">느좋<span>NEUJOH</span></Link>}
function App(){
  const [owner,setOwner]=useState(demo?'demo':'')
  const [checking,setChecking]=useState(Boolean(client))
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    if(!client) return
    let active=true
    let seq=0
    const auth=client
    const authorize=async(id?:string)=>{
      const current=++seq
      if(!id) {setOwner('');setChecking(false);return}
      const {data,error}=await auth.from('allowed_users').select('user_id').eq('user_id',id).maybeSingle()
      if(!active || seq!==current) return
      if(error || !data) {
        setOwner('')
        setError(error ? '접근 권한을 확인할 수 없습니다.' : '허용된 계정만 사용할 수 있습니다.')
        await auth.auth.signOut({scope:'local'})
      } else {setError('');setOwner(id)}
      if(active) setChecking(false)
    }
    const {data:{subscription}}=auth.auth.onAuthStateChange((event,session)=>{
      if(event==='SIGNED_OUT') {void authorize();return}
      const id=session?.user.id
      setTimeout(()=>{if(active) void authorize(id)},0)
    })
    return ()=>{active=false;subscription.unsubscribe()}
  },[])
  async function login(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const fd=new FormData(e.currentTarget)
    setBusy(true);setError('')
    try {
      const {error}=await client!.auth.signInWithPassword({email:String(fd.get('email')),password:String(fd.get('password'))})
      if(error) setError('로그인할 수 없습니다. 이메일과 비밀번호를 확인하세요.')
    } catch {setError('로그인 서버에 연결할 수 없습니다.')}
    finally {setBusy(false)}
  }
  if(checking) return <Layout><p role="status">접근 권한을 확인하는 중입니다.</p></Layout>
  if(!owner) return <Layout>
    <h1>느낌 좋은 곳들의 기록</h1>
    {client ? <form onSubmit={login} className="stack"><Field title="이메일" name="email" type="email" required/><Field title="비밀번호" name="password" type="password" required/><button className="primary" disabled={busy}>{busy?'로그인 중':'로그인'}</button></form>
      : <p>이 서비스의 Supabase 연결 설정이 필요합니다. 프로젝트 README의 연결 절차를 확인하세요.</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </Layout>
  return <Archive key={owner} owner={owner}/>
}

function Archive({owner}:{owner:string}){
  const [data,setData]=useState<Data|null>(null)
  const [thumbs,setThumbs]=useState<Record<string,string>>({})
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [search,setSearch]=useState('')
  const [filters,setFilters]=useState({category:'',city:''})
  const [params,setParams]=useSearchParams()
  const draft=useRef<{id:string;photos:Set<string>}|null>(null)
  const go=useNavigate()
  const {id}=useParams()
  const section=params.get('view') || 'all'
  const dialog=params.get('dialog')==='edit'?'edit':params.get('dialog')==='add'?'add':null
  const view=['favorite','collections','settings','trash','inbox'].includes(section)?section:'all'
  const place=data?.places.find(row=>row.id===id && !row.deleted_at)
  const [gallery,setGallery]=useState<Record<string,string>>({})
  const refresh=async()=>{const next=await fetchData();setData(next)}
  useEffect(()=>{
    let active=true
    fetchData().then(async next=>{
      if(!demo) {await seed(next);next=await fetchData()}
      if(active) setData(next)
    }).catch(e=>active && setError(message(e)))
    return ()=>{active=false}
  },[])
  useEffect(()=>{
    if(!data) return
    let active=true
    const refreshPhotos=()=>{photoUrls(data).then(v=>active&&setThumbs(v)).catch(e=>active&&setError(message(e)))}
    refreshPhotos()
    const timer=window.setInterval(refreshPhotos,240000)
    return ()=>{active=false;clearInterval(timer)}
  },[data])
  useEffect(()=>{
    setGallery({})
    if(!place || !data) return
    let active=true
    const refreshPhotos=()=>{photoUrls({...data,photos:data.photos.filter(p=>p.place_id===place.id)},false).then(v=>active&&setGallery(v)).catch(e=>active&&setError(message(e)))}
    refreshPhotos()
    const timer=window.setInterval(refreshPhotos,240000)
    return ()=>{active=false;clearInterval(timer)}
  },[place,data])
  useEffect(()=>{
    if(!notice) return
    const timeout=setTimeout(()=>setNotice(''),3500)
    return ()=>clearTimeout(timeout)
  },[notice])

  async function action(task:()=>Promise<void>,success:string,after?:()=>void){
    setBusy(true);setError('')
    try {await task();await refresh();setNotice(success);after?.()}
    catch(e){setError(message(e));await refresh().catch(()=>{})}
    finally{setBusy(false)}
  }
  function showDialog(name:string){draft.current=null;const p=new URLSearchParams(params);p.set('dialog',name);setParams(p)}
  function hideDialog(){draft.current=null;const p=new URLSearchParams(params);p.delete('dialog');setParams(p)}
  function currentDraft(){return draft.current ??= {id:crypto.randomUUID(),photos:new Set()}}
  async function savePhotos(files:FormDataEntryValue[], placeId:string, visitId:string|null) {
    const current=currentDraft()
    for (const file of files) if (file instanceof File && file.size) {
      const key=JSON.stringify([file.name,file.size,file.lastModified])
      if(current.photos.has(key)) continue
      await uploadPhoto(file,owner,placeId,visitId)
      current.photos.add(key)
    }
  }
  function reset(){setFilters({category:'',city:''});setSearch('')}
  const active=data?.places.filter(p=>!p.deleted_at)||[]
  const collection=params.get('collection')
  const visible=useMemo(()=>{
    if(!data) return []
    const query=norm(search)
    return data.places.filter(p=>{
      if(p.deleted_at || (view==='favorite' && !p.is_favorite)) return false
      if(view==='collections' && collection && !data.collection_places.some(x=>x.place_id===p.id && x.collection_id===collection)) return false
      if((filters.category && filters.category!==p.category_id) || (filters.city && filters.city!==p.city)) return false
      if(!query) return true
      const menus=data.place_menus.filter(r=>r.place_id===p.id).map(r=>r.name)
      const tags=data.place_tags.filter(r=>r.place_id===p.id).map(r=>label(data.tags,r.tag_id))
      return norm([p.name,p.branch_name,address(p),p.personal_note,p.ai_summary,...menus,...tags].join(' ')).includes(query)
    }).sort((a,b)=>b.created_at.localeCompare(a.created_at))
  },[data,view,search,filters,collection])
  const options=(table:string):[string,string][]=>data?.[table].map(r=>[r.id,r.name]).sort((a,b)=>a[1].localeCompare(b[1],'ko')) as [string,string][] || []
  const region=(key:string)=>[...new Set<string>(active.map(p=>p[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')).map(v=>[v,v] as [string,string])
  const searchFilter=(key:keyof typeof filters,title:string,opts:[string,string][]) => <select aria-label={title} value={filters[key]} onChange={e=>setFilters(f=>({...f,[key]:e.target.value}))}><option value="">{title}</option>{opts.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select>
  const toggle=(p:Row)=>action(async()=>put('places',[{...p,is_favorite:!p.is_favorite}]),p.is_favorite?'즐겨찾기에서 뺐습니다.':'즐겨찾기에 저장했습니다.')
  function trashPlace(p:Row, fromDetail=false) {
    if(busy || !confirm(p.name+' 공간을 휴지통으로 옮길까요? 나중에 복구할 수 있습니다.')) return
    void action(()=>setPlaceDeleted(p.id,true),'휴지통으로 옮겼습니다.',fromDetail?()=>go('/'):undefined)
  }
  const heading=view==='collections' && collection ? label(data?.collections||[],collection)||'컬렉션' : view==='favorite'?'즐겨찾기':'전체 공간'
  const placeLinks=(p:Row)=>maps(p).map((url,i)=><a key={url} href={url} target="_blank" rel="noreferrer">{['네이버지도','카카오맵','구글지도'][i]} <ArrowUpRight size={14}/></a>)
  const galleryPhotos=data?.photos.filter(p=>p.place_id===id && !p.visit_id).sort((a,b)=>Number(Boolean(b.is_cover))-Number(Boolean(a.is_cover)))||[]
  const priorVisits=data?.visits.filter(v=>v.place_id===id).sort((a,b)=>b.visited_on.localeCompare(a.visited_on))||[]
  function picture(p:Row){
    const set=data!.photos.filter(x=>x.place_id===p.id && !x.visit_id)
    const photo=set.find(x=>x.is_cover)||set[0]
    return photo && thumbs[photoFields(photo)]
  }
  function savePlace(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const fd=new FormData(e.currentTarget)
    const old=dialog==='edit'?place:data!.places.find(p=>p.id===draft.current?.id)
    const name=textVal(fd,'name')
    if(!name){setError('공간 이름을 입력하세요.');return}
    const inputAddress=[...['province','city','district','address'].map(k=>textVal(fd,k))].filter(Boolean).join(' ')
    const duplicates=data!.places.filter(p=>p.id!==old?.id && (
      (norm(p.name)===norm(name) && (!inputAddress || !address(p) || norm(address(p))===norm(inputAddress))) ||
      ['naver_map_url','kakao_map_url','instagram_url','phone'].some(k=>textVal(fd,k) && norm(p[k])===norm(textVal(fd,k)))
    ))
    if(duplicates.length && !confirm('비슷한 저장 기록이 있습니다. 그래도 저장할까요?\n'+duplicates.map(p=>p.name+(p.deleted_at?' (휴지통)':'')).join(', '))) return
    const placeId=old?.id||currentDraft().id
    const patch:Row={...old,id:placeId,name,type_id:textVal(fd,'type_id'),category_id:textVal(fd,'category_id'),
      is_favorite:fd.has('is_favorite'),personal_note:textVal(fd,'personal_note')}
    for(const [key] of simpleFields) patch[key]=textVal(fd,key)
    for(const key of ['naver_map_url','kakao_map_url','google_map_url']) patch[key]=safeUrl(textVal(fd,key))||null
    const fileList=fd.getAll('photos').filter((file):file is File=>file instanceof File && file.size>0)
    void action(async()=>{
      await put('places',[patch])
      const menus=[...new Set((textVal(fd,'menus')||'').split(',').map(t=>t.trim()).filter(Boolean))]
      for (const row of data!.place_menus.filter(r=>r.place_id===placeId && !menus.includes(r.name))) await remove('place_menus',{place_id:placeId,name:row.name})
      await put('place_menus',menus.map(name=>({place_id:placeId,name})))
      for(const row of data!.collection_places.filter(r=>r.place_id===placeId && !fd.getAll('collections').includes(r.collection_id))) await remove('collection_places',{place_id:placeId,collection_id:row.collection_id})
      await put('collection_places',fd.getAll('collections').map(collection_id=>({place_id:placeId,collection_id})))
      await savePhotos(fileList,placeId,null)
    },'공간을 저장했습니다.',()=>{draft.current=null;go('/place/'+placeId)})
  }
  function createCollection(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=e.currentTarget
    const name=textVal(new FormData(form),'name')
    if(!name) return
    if(data!.collections.some(row=>row.name===name)){setError('이미 같은 이름의 컬렉션이 있습니다.');return}
    const id=crypto.randomUUID()
    void action(()=>put('collections',[{id,name}]),'컬렉션을 추가했습니다.',()=>{
      form.reset()
      go('/?view=collections&collection='+id)
    })
  }
  const download=(name:string,value:string,type:string)=>{
    const url=URL.createObjectURL(new Blob([value],{type}));const a=document.createElement('a')
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  if(!data) return <Layout><p role="status">{error||'공간을 불러오는 중입니다.'}</p>{error&&<button onClick={()=>client?.auth.signOut()}>로그아웃</button>}</Layout>
  const atOverview=!id&&!['settings','trash','inbox'].includes(view)
  return <>
    <header className="header"><div className="head-inner"><Logo/><label className="search"><Search size={19}/><input aria-label="통합 검색" placeholder="공간, 지역, 메뉴, 태그 검색" value={search} onChange={e=>{setSearch(e.target.value);if(!atOverview)go('/')}}/>{search&&<IconButton title="검색어 지우기" onClick={()=>setSearch('')}><X size={16}/></IconButton>}</label>
      <Link className="inbox-shortcut" aria-label="임시보관함" aria-current={view==='inbox'?'page':undefined} to="/?view=inbox"><InboxIcon size={20}/><span>임시보관함</span></Link>
      <div className="head-actions"><button className="primary" onClick={()=>showDialog('add')}><Plus size={18}/> 공간 추가</button><Link className="iconbutton" title="설정" aria-label="설정" to="/?view=settings"><Settings size={21}/></Link></div></div></header>
    <main>
    {demo&&<div className="demo">로컬 데모 <span>가상의 장소 15개 · 이 브라우저에 저장</span></div>}
    {error&&<div className="error banner" role="alert">{error}<IconButton title="오류 닫기" onClick={()=>setError('')}><X size={16}/></IconButton></div>}
    {id ? place ? <section className="detail">
      <Link to="/" className="back">전체 공간</Link>
      <div className="detail-head"><div><div className="eyebrow">{label(data.place_types,place.type_id)||'공간'} {label(data.categories,place.category_id)&&' / '+label(data.categories,place.category_id)}</div><h1>{place.name} {place.branch_name}</h1><p>{address(place)}</p></div><div className="inline"><IconButton title={place.is_favorite?'즐겨찾기 해제':'즐겨찾기 추가'} onClick={()=>void toggle(place)}><Heart size={21} fill={place.is_favorite?'currentColor':'none'}/></IconButton><button onClick={()=>showDialog('edit')}>수정</button><button className="danger" disabled={busy} onClick={()=>trashPlace(place,true)}><Trash2 size={16}/> 삭제</button></div></div>
      <div className="detail-grid"><div>{galleryPhotos.length>0 ? <div className="gallery">{galleryPhotos.map((p,i)=><figure key={p.id}>{(gallery[p.path]||thumbs[photoFields(p)])&&<img src={gallery[p.path]||thumbs[photoFields(p)]} alt={'공간 사진 '+(i+1)}/>}<figcaption>{p.is_cover?'대표 사진':<button disabled={busy} onClick={()=>void action(async()=>{for(const x of galleryPhotos.filter(x=>x.is_cover))await put('photos',[{...x,is_cover:false}]);await put('photos',[{...p,is_cover:true}])},'대표 사진을 지정했습니다.')}>대표로 지정</button>}<IconButton title="사진 삭제" onClick={()=>{if(confirm('이 사진을 삭제할까요?'))void action(async()=>{await deletePhotoFiles([p]);await remove('photos',{id:p.id})},'사진을 삭제했습니다.')}}><Trash2 size={16}/></IconButton></figcaption></figure>)}</div>:<ReferencePhoto choice={referenceCover(place,label(data.categories,place.category_id),data.place_menus.filter(row=>row.place_id===place.id).map(row=>row.name))} detail/>}</div>
      <div className="facts"><div className="eyebrow">{place.visit_status==='visited'?'다녀온 곳':'가보고 싶은 곳'}{place.personal_rating!=null?' · ★ '+place.personal_rating:''}</div>
      {data.place_menus.some(r=>r.place_id===id)&&<p><strong>대표 메뉴</strong> {data.place_menus.filter(r=>r.place_id===id).map(r=>r.name).join(', ')}</p>}
      <dl>{basics.filter(([k])=>!['address','branch_name','province','city','district','personal_rating'].includes(k)&&place[k]!=null).map(([key,title])=><div key={key}><dt>{title}</dt><dd>{place[key]}</dd></div>)}{place.parking!=null&&<div><dt>주차</dt><dd>{place.parking?'가능':'불가'}</dd></div>}{place.revisit_intention!=null&&<div><dt>재방문 의사</dt><dd>{place.revisit_intention?'있음':'없음'}</dd></div>}</dl>
      <div className="map-links">{placeLinks(place)}{place.phone&&<a href={'tel:'+String(place.phone).replace(/[^+\d]/g,'')}>전화 걸기</a>}{address(place)&&<button onClick={()=>navigator.clipboard.writeText(address(place)).then(()=>setNotice('주소를 복사했습니다.')).catch(e=>setError(message(e)))}>주소 복사</button>}</div>
      <div className="chips">{data.place_tags.filter(r=>r.place_id===id).map(r=><span key={r.tag_id}>{label(data.tags,r.tag_id)}{r.is_recommended?' · 추천':''}</span>)}</div>
      {place.personal_note&&<div className="record"><h3>개인 메모</h3><p>{place.personal_note}</p></div>}
      {['ai_summary','atmosphere','spatial_features','architectural_features','interior_style','recommended_occasions'].some(k=>place[k])&&<div className="record"><h3>공간 정보</h3>{(['ai_summary','atmosphere','spatial_features','architectural_features','interior_style','recommended_occasions']).filter(k=>place[k]).map(k=><p key={k}>{place[k]}</p>)}</div>}
      <div className="map-links">{links.slice(3).filter(([k])=>safeUrl(place[k])).map(([k,n])=><a key={k} href={safeUrl(place[k])} target="_blank" rel="noreferrer">{n} <ArrowUpRight size={14}/></a>)}
      {data.place_sources.filter(r=>r.place_id===id&&safeUrl(r.url)).map(r=><a key={r.url} href={safeUrl(r.url)} target="_blank" rel="noreferrer">{r.source_type || '출처'}{r.source_account?' · '+r.source_account:''} <ArrowUpRight size={14}/></a>)}</div>
      {(place.last_verified_at||place.verification_status==='review')&&<p className="muted">{place.verification_status==='review'?'확인 필요':'마지막 확인'} {place.last_verified_at}</p>}
      </div></div>
      {priorVisits.length>0&&<details className="settings-group"><summary>이전 방문 기록</summary><div className="visits">{priorVisits.map(v=><article key={v.id}><time>{v.visited_on}</time><strong>{[v.ordered_menu,v.amount!=null?Number(v.amount).toLocaleString('ko-KR')+'원':'',v.rating!=null?'★ '+v.rating:''].filter(Boolean).join(' · ')}</strong>{v.companions&&<div>{v.companions}</div>}{v.review&&<p>{v.review}</p>}<div className="strip">{data.photos.filter(p=>p.visit_id===v.id).map(p=>(gallery[p.path]||thumbs[photoFields(p)])&&<img key={p.id} src={gallery[p.path]||thumbs[photoFields(p)]} alt="방문 사진"/>)}</div></article>)}</div></details>}
    </section>:<div className="empty">공간을 찾을 수 없습니다. <Link to="/">홈으로</Link></div> :
    view==='inbox'?<Inbox owner={owner} data={data} busy={busy} action={action}/>:
    view==='settings'||view==='trash'?<section className="settings"><div className="section-head"><h1>{view==='trash'?'휴지통':'설정'}</h1></div>
      {view==='trash'?<><Link to="/?view=settings">설정으로 돌아가기</Link>{data.places.filter(p=>p.deleted_at).sort((a,b)=>b.deleted_at.localeCompare(a.deleted_at)).map(p=><div className="settings-line" key={p.id}><strong>{[p.name,p.branch_name].filter(Boolean).join(' ')}</strong><button disabled={busy} onClick={()=>void action(()=>setPlaceDeleted(p.id,false),'복구했습니다.')}>복구</button><button disabled={busy} className="danger" onClick={()=>{if(confirm('사진과 방문 기록을 포함해 '+p.name+'을(를) 영구 삭제할까요?'))void action(async()=>{await deletePhotoFiles(data.photos.filter(f=>f.place_id===p.id));await remove('places',{id:p.id})},'영구 삭제했습니다.')}}>영구 삭제</button></div>)}{!data.places.some(p=>p.deleted_at)&&<p className="empty">휴지통이 비어 있습니다.</p>}</>:<>
      <div className="settings-line"><Link to="/?view=trash"><Trash2 size={17}/> 휴지통</Link></div>
      <details className="settings-group"><summary>백업 및 복원</summary><div className="settings-line">
        <button disabled={busy} onClick={()=>void action(async()=>download('neujoh-backup.json',JSON.stringify(await makeBackup(data)),'application/json'),'백업을 내려받았습니다.')}>JSON 백업</button>
        <label className="file-button">JSON 복원<input type="file" accept=".json,application/json" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file&&confirm('같은 ID의 기록을 백업 내용으로 복원할까요?'))void action(async()=>restoreBackup(JSON.parse(await file.text()),owner),'백업을 복원했습니다.')}}/></label>
      </div></details>
      <div className="settings-line"><a href={import.meta.env.BASE_URL+'cover-credits.html'} target="_blank" rel="noreferrer">참고 이미지 출처 <ArrowUpRight size={16}/></a></div>
      {client&&<button onClick={()=>void client!.auth.signOut().then(({error})=>error&&setError(message(error)))}><LogOut size={17}/> 로그아웃</button>}
      </>}
    </section>:
    <><nav className="tabs compact-tabs" aria-label="공간 탐색">{viewOptions.map(([key,title,Icon])=><Link key={key} className={view===key?'selected':''} aria-current={view===key?'page':undefined} to={key==='all'?'/':'/?view='+key}><Icon size={16}/>{title}</Link>)}</nav>
    {view==='collections'&&<div className="collection-bar">{options('collections').map(([id,name])=><Link key={id} className={collection===id?'selected':''} to={'/?view=collections&collection='+id}>{name}</Link>)}<details className="add-collection"><summary>컬렉션 추가</summary><form className="inline" onSubmit={createCollection}><input name="name" aria-label="컬렉션 이름" required maxLength={60}/><button disabled={busy}>저장</button></form></details></div>}
    <div className="section-head archive-heading"><h1>{heading} <span>{visible.length}</span></h1><div className="filters">
      {searchFilter('city','지역',region('city'))}
      {searchFilter('category','카테고리',options('categories').filter(([id])=>active.some(p=>p.category_id===id)))}
      {(search||filters.category||filters.city)&&<button onClick={reset}>초기화</button>}
    </div></div>
    {!visible.length&&<div className="empty">{active.length?'조건에 맞는 공간이 없습니다.':'아직 저장한 공간이 없습니다.'}<button onClick={()=>active.length?reset():showDialog('add')}>{active.length?'검색 초기화':'첫 공간 추가'}</button></div>}
    <div className="cards">{visible.map(p=><article className="card" key={p.id}>
      <div className="tile"><Link to={'/place/'+p.id} aria-label={p.name+' 상세보기'}>{picture(p)?<img src={picture(p)} alt="" loading="lazy"/>:<ReferencePhoto choice={referenceCover(p,label(data.categories,p.category_id),data.place_menus.filter(row=>row.place_id===p.id).map(row=>row.name))}/>}</Link>
      <IconButton title={p.is_favorite?'즐겨찾기 해제':'즐겨찾기 추가'} className={'heart '+(p.is_favorite?'favorite':'')} onClick={()=>!busy&&void toggle(p)}><Heart size={19} fill={p.is_favorite?'currentColor':'none'}/></IconButton></div>
      <div className="card-footer"><Link to={'/place/'+p.id} className="card-copy"><span className="category">{label(data.place_types,p.type_id)||'공간'}{p.verification_status==='review'?' · 확인 필요':''}</span><h3>{p.name} {p.branch_name}</h3><p>{[p.city,p.district].filter(Boolean).join(' · ')||p.province||'지역 미등록'}{p.personal_rating!=null?' · ★ '+p.personal_rating:''}</p></Link>
      <IconButton className="card-trash" title={[p.name,p.branch_name,'삭제'].filter(Boolean).join(' ')} onClick={()=>trashPlace(p)}><Trash2 size={17}/></IconButton></div>
    </article>)}</div>
    </>}
    </main>
    <nav className="bottom" aria-label="빠른 메뉴"><Link className={view==='all'&&!id?'current':''} to="/"><Home size={21}/>홈</Link><Link className={view==='favorite'?'current':''} to="/?view=favorite"><Heart size={21}/>즐겨찾기</Link><button onClick={()=>showDialog('add')}><Plus size={23}/>추가</button><Link className={view==='inbox'?'current':''} to="/?view=inbox"><InboxIcon size={21}/>임시보관</Link><Link className={view==='settings'?'current':''} to="/?view=settings"><Settings size={21}/>설정</Link></nav>
    {notice&&<div role="status" className="toast">{notice}</div>}
    {dialog&&<Modal title={dialog==='edit'?'공간 수정':'공간 추가'} close={hideDialog} busy={busy}>
    {error&&<p className="error" role="alert">{error}</p>}
    {dialog==='add'&&<Link className="inbox-from-add" to="/?view=inbox"><InboxIcon size={17}/> 링크나 캡처만 임시 저장</Link>}
    <PlaceForm key={dialog+'-'+(place?.id||'new')} data={data} place={dialog==='edit'?place:undefined} onSave={savePlace} busy={busy} options={options}/>
    </Modal>}
  </>
}

function PhotoInput(){return <label className="upload"><Camera size={19}/> 사진 첨부<input type="file" accept="image/*" name="photos" multiple/><small>사진을 저장할 때 크기를 줄이고 촬영 위치정보를 제거합니다.</small></label>}
function PlaceForm({data,place,onSave,busy,options}:{data:Data,place?:Row,onSave:(e:FormEvent<HTMLFormElement>)=>void,busy:boolean,options:(t:string)=>[string,string][]}){
  return <form className="form" onSubmit={onSave}>
    <Field title="공간 이름" name="name" value={place?.name} required/>
    <div className="field-grid"><Choice title="공간 유형" name="type_id" value={place?.type_id} options={options('place_types')}/><Choice title="세부 카테고리" name="category_id" value={place?.category_id} options={options('categories')}/></div>
    <Field title="네이버지도" name="naver_map_url" type="url" value={place?.naver_map_url}/>
    <PhotoInput/>
    <details><summary>주소, 메뉴, 메모</summary><div className="field-grid">
      {simpleFields.map(([name,title])=><Field key={name} name={name} title={title} type={name==='phone'?'tel':'text'} value={place?.[name]}/>)}
      <Field name="menus" title="대표 메뉴 (쉼표로 구분)" value={data.place_menus.filter(r=>r.place_id===place?.id).map(r=>r.name).join(', ')}/>
      {links.slice(1,3).map(([name,title])=><Field key={name} name={name} title={title} type="url" value={place?.[name]}/>)}
    </div><label>개인 메모<textarea name="personal_note" rows={3} defaultValue={place?.personal_note||''}/></label>
    <div className="checks"><label><input type="checkbox" name="is_favorite" defaultChecked={place?.is_favorite}/>즐겨찾기</label>{options('collections').map(([id,name])=><label key={id}><input type="checkbox" name="collections" value={id} defaultChecked={data.collection_places.some(r=>r.place_id===place?.id&&r.collection_id===id)}/>{name}</label>)}</div></details>
    <button className="primary" disabled={busy}>{busy?'저장 중':'공간 저장'}</button>
  </form>
}
function Modal({title,children,busy,close}:{title:string,children:ReactNode,busy:boolean,close:()=>void}) {
  return <dialog aria-label={title} ref={node=>{if(node&&!node.open)node.showModal()}} onCancel={e=>{e.preventDefault();if(!busy)close()}}><div className="modal-head"><h2>{title}</h2><IconButton title="닫기" onClick={()=>{if(!busy)close()}}><X size={22}/></IconButton></div>{children}</dialog>
}
function ReferencePhoto({choice,detail=false}:{choice:{file:string,alt:string},detail?:boolean}) {
  const [failed,setFailed]=useState(false)
  return <div className={'reference-photo '+(detail?'reference-detail':'')}>
    {failed?<div className="placeholder"><MapPin size={24}/></div>:<img src={import.meta.env.BASE_URL+'covers/'+choice.file} alt={choice.alt+' 참고 이미지'} loading="lazy" onError={()=>setFailed(true)}/>}
    <span>참고 이미지</span>
  </div>
}

import { Routes, Route } from 'react-router-dom'
createRoot(document.getElementById('root')!).render(<HashRouter><Routes><Route path="/" element={<App/>}/><Route path="/place/:id" element={<App/>}/><Route path="*" element={<App/>}/></Routes></HashRouter>)
if(import.meta.env.PROD && 'serviceWorker' in navigator) window.addEventListener('load',()=>{void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(()=>{})})
