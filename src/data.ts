import { createClient } from '@supabase/supabase-js'

export type Row = Record<string, any>
export type Data = Record<string, Row[]>
export const tables = ['place_types','categories','tags','places','place_sources','place_menus','place_tags','visits','photos','inbox_items','inbox_images']
export const keys: Record<string,string> = {
  place_sources:'place_id,url',place_menus:'place_id,name',place_tags:'place_id,tag_id',
}
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const client = url && key?.startsWith('sb_publishable_') ? createClient(url,key) : null
export const demo = import.meta.env.DEV && !client
export const types = '음식점 카페 베이커리 술집 숙소 건축물 복합문화공간 전시공간 편집숍 여행지 자연경관 기타'.split(' ')
export const categories = '한식 일식 중식 양식 아시안 고기 해산물 국밥 면류 분식 카페 베이커리 디저트 술집 기타'.split(' ')
export const tags = '데이트,가족외식,부모님,아이와 함께,혼밥,회식,가성비,분위기 좋은,노포,미슐랭,재방문 필수,주차 편리,여행,출장,건축이 좋은 공간,인테리어 참고'.split(',')
export const empty = () => Object.fromEntries(tables.map(table=>[table,[]])) as Data
const localKey = 'neujoh-local-demo-v1'
let localData: Data | undefined
const bucket = () => client!.storage.from('place-photos')

export async function fetchData(): Promise<Data> {
  if (demo) {
    if (localData) return localData
    const stored = localStorage.getItem(localKey)
    if (!stored) return localData = (await import('./demo')).sample()
    const previous = JSON.parse(stored)
    localData = Object.fromEntries(tables.map(table=>[table,previous[table] ?? []]))
    return localData!
  }
  if (!client) throw Error('Supabase 설정이 필요합니다.')
  return Object.fromEntries(await Promise.all(tables.map(async table=>{
    const rows: Row[] = []
    const order = (keys[table] || 'id').split(',')
    for (let start=0;;start+=500) {
      let query = client!.from(table).select('*')
      for (const column of order) query = query.order(column)
      const {data,error} = await query.range(start,start+499)
      if (error) throw error
      rows.push(...data)
      if (data.length<500) break
    }
    return [table,rows]
  })))
}

export async function put(table:string, rows:Row[]) {
  if (!rows.length) return
  const conflict = keys[table] || 'id'
  if (demo) {
    const old = await fetchData()
    const next = [...old[table]]
    for (const row of rows) {
      const index = next.findIndex(value=>conflict.split(',').every(k=>value[k]===row[k]))
      const stamped = table==='places' || table==='inbox_items' ? {created_at:new Date().toISOString(),...next[index],...row,updated_at:new Date().toISOString()} : {...next[index],...row}
      if (index<0) next.push(stamped)
      else next[index]=stamped
    }
    const updated = {...old,[table]:next}
    localStorage.setItem(localKey, JSON.stringify(updated))
    localData = updated
    return
  }
  const {error} = await client!.from(table).upsert(rows,{onConflict:conflict})
  if (error) throw error
}

export async function remove(table:string, match:Row) {
  if (demo) {
    const old=await fetchData()
    const updated={...old,[table]:old[table].filter(row=>!Object.entries(match).every(([k,v])=>row[k]===v))}
    if (table==='places') {
      for(const child of tables.filter(t=>old[t].some(row=>row.place_id))) updated[child]=old[child].filter(row=>row.place_id!==match.id)
    }
    if(table==='inbox_items') updated.inbox_images=old.inbox_images.filter(row=>row.item_id!==match.id)
    localStorage.setItem(localKey, JSON.stringify(updated))
    localData=updated
    return
  }
  const {error}=await client!.from(table).delete().match(match)
  if(error) throw error
}

export async function setPlaceDeleted(id:string, deleted:boolean) {
  const deleted_at=deleted ? new Date().toISOString() : null
  if(demo) {
    const data=await fetchData()
    if(!data.places.some(place=>place.id===id && Boolean(place.deleted_at)!==deleted)) {
      throw Error('공간 상태가 이미 변경되었습니다. 목록을 다시 확인하세요.')
    }
    await put('places',[{id,deleted_at}])
    return
  }
  let query=client!.from('places').update({deleted_at}).eq('id',id)
  query=deleted ? query.is('deleted_at',null) : query.not('deleted_at','is',null)
  const {data,error}=await query.select('id').maybeSingle()
  if(error) throw error
  if(!data) throw Error('공간 상태가 이미 변경되었습니다. 목록을 다시 확인하세요.')
}
export async function seed(data:Data) {
  for(const [table,names] of Object.entries({place_types:types,categories,tags})) {
    if(data[table].length===0) await put(table,names.map(name=>({id:crypto.randomUUID(),name})))
  }
}

export function safeUrl(value:string|null|undefined) {
  try {const url=new URL(value || ''); return ['https:','http:'].includes(url.protocol) ? url.href : ''}
  catch {return ''}
}
export const readFile = (file:Blob) => new Promise<string>((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(String(reader.result))
  reader.onerror=reject
  reader.readAsDataURL(file)
})
async function resize(file:File, max:number) {
  const bitmap=await createImageBitmap(file)
  const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#ffffff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(Error('사진을 변환할 수 없습니다.')),'image/jpeg',0.82))
}
export async function uploadPhoto(file:File, owner:string, place:string, visit:string|null) {
  const id=crypto.randomUUID()
  const [image,thumbnail]=await Promise.all([resize(file,1600),resize(file,520)])
  const path=demo ? await readFile(image) : owner+'/'+id+'.jpg'
  const thumbnail_path=demo ? null : owner+'/'+id+'-thumb.jpg'
  const uploaded:string[]=[]
  try {
    if(!demo) for(const [name,blob] of [[path,image],[thumbnail_path!,thumbnail]] as const) {
      const {error}=await bucket().upload(name,blob,{contentType:'image/jpeg',cacheControl:'0'})
      if(error) throw error
      uploaded.push(name)
    }
    await put('photos',[{id,place_id:place,visit_id:visit,path,thumbnail_path}])
  } catch(error) {
    if(uploaded.length) await bucket().remove(uploaded)
    throw error
  }
}

export async function uploadInboxImage(file:File, owner:string, item:string, id:string) {
  const photo=await resize(file,1800)
  const path=demo ? await readFile(photo) : owner+'/inbox/'+id+'.jpg'
  if(!demo) {
    const {error}=await bucket().upload(path,photo,{upsert:true,contentType:'image/jpeg',cacheControl:'0'})
    if(error) throw error
  }
  await put('inbox_images',[{id,item_id:item,path}])
}

export async function photoUrls(data:Data,thumb=true) {
  const unique=[...new Set<string>(data.photos.map(p=>thumb ? p.thumbnail_path || p.path : p.path))]
  if(demo) return Object.fromEntries(unique.map(path=>[path,path]))
  if(!unique.length) return {}
  const {data:signed,error}=await bucket().createSignedUrls(unique,300)
  if(error) throw error
  return Object.fromEntries(signed.flatMap(p=>p.path && p.signedUrl ? [[p.path,p.signedUrl]] : []))
}
export async function deletePhotoFiles(photos:Row[]) {
  if(demo || !photos.length) return
  const {error}=await bucket().remove(photos.flatMap(p=>[p.path,p.thumbnail_path].filter(Boolean)))
  if(error) throw error
}

export async function makeBackup(data:Data) {
  const images:Record<string,string>={}
  if(!demo) for(const photo of [...data.photos,...data.inbox_images]) for(const path of [photo.path,photo.thumbnail_path].filter(Boolean)) {
    const {data:blob,error}=await bucket().download(path)
    if(error) throw error
    images[path]=await readFile(blob)
  }
  return {version:1,data,images}
}
export async function restoreBackup(input:any,owner:string) {
  const inboxTables=['inbox_items','inbox_images']
  if(input.version!==1 || !input.data || !tables.filter(t=>!inboxTables.includes(t)).every(t=>Array.isArray(input.data[t]))) throw Error('느좋 JSON 백업 파일을 선택하세요.')
  const images=input.images || {}
  const data={...empty(),...input.data} as Data
  if(!inboxTables.every(t=>Array.isArray(data[t]))) throw Error('임시보관함 백업 형식이 올바르지 않습니다.')
  if([...data.photos,...data.inbox_images].some(p=>!demo && (!p.path?.startsWith(owner+'/') || (p.thumbnail_path && !p.thumbnail_path.startsWith(owner+'/'))))) {
    throw Error('이 계정에서 만든 백업만 복원할 수 있습니다.')
  }
  if(!demo) for(const [path,contents] of Object.entries(images)) {
    if(!path.startsWith(owner+'/') || typeof contents!=='string' || !/^data:image\/(jpeg|png|webp);base64,/.test(contents)) throw Error('백업 사진 형식이 올바르지 않습니다.')
    const blob=await (await fetch(contents)).blob()
    const {error}=await bucket().upload(path,blob,{upsert:true,contentType:blob.type,cacheControl:'0'})
    if(error) throw error
  }
  for(const table of tables) {
    await put(table,data[table].map(({owner_id,...row})=>row))
  }
}

export const message = (error:unknown) => (error as {message?:string})?.message || '작업을 완료하지 못했습니다.'

