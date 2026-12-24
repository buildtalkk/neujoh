import {categories,empty,tags,types} from './data'
const images=import.meta.glob('./demo-images/*.jpg',{eager:true,query:'?url',import:'default'}) as Record<string,string>
const names=['시오 라멘','화덕과 밀','스시 마루','오전의 빵','오프데이 버거','모스 테이블','숯과 계절','크림 아틀리에','한 끼 정원','성수의 벽','여백 문고','숲길 스테이','사슴이 걷는 숲','빛의 전시실','해 질 녘 언덕']
const city=['마포구','성동구','용산구','종로구','마포구','성동구','용산구','종로구','종로구','성동구','마포구','양양군','평창군','용산구','서귀포시']
const kind=[0,0,0,2,0,0,0,1,0,5,8,4,10,7,9]
const food=[8,3,1,11,3,3,5,12,0,14,14,14,14,14,14]
export function sample() {
  const data=empty()
  data.place_types=types.map((name,i)=>({id:'type-'+i,name}))
  data.categories=categories.map((name,i)=>({id:'category-'+i,name}))
  data.tags=tags.map((name,i)=>({id:'tag-'+i,name}))
  data.collections=[{id:'weekend',name:'주말에 가볼 곳'}]
  const notes=['진한 국물과 반숙 달걀이 잘 어울리는 라멘 기록.','창가 자리와 바삭한 화덕 피자가 있는 곳.','가볍게 들러 초밥을 먹고 싶을 때.','고소한 통밀빵을 챙겨 산책하기.','햄버거와 감자튀김이 생각나는 날.','초록빛 페스토와 제철 재료.','숯불 향이 있는 저녁 식사.','식사 후 천천히 디저트를 즐길 곳.','여러 반찬이 놓인 한 상.','재료의 질감과 빛을 살펴보기.','책과 물건을 고르는 데 시간을 쓰기 좋은 곳.','숲 가장자리에 자리한 작은 숙소.','오전에 천천히 걸어보고 싶은 숲길.','빛과 벽이 만드는 깊이가 있는 전시 공간.','해가 지기 전에 도착해 산책하기.']
  data.places=names.map((name,i)=>({
    id:'sample-'+i,name,type_id:'type-'+kind[i],category_id:'category-'+food[i],city:city[i],
    province:i<11 || i===13?'서울':i===14?'제주':'강원',district:i===0?'연남동':null,
    visit_status:i%3===0?'visited':'wanted',is_favorite:[1,3,5,9].includes(i),
    personal_rating:i%3===0?4.5:null,parking:i%4===0?true:null,
    ai_summary:notes[i],verification_status:i%6===0?'review':'verified',
    created_at:new Date(Date.UTC(2026,11,20-i)).toISOString(),
  }))
  data.photos=names.flatMap((_,i)=>images['./demo-images/'+i+'.jpg'] ? [{id:'photo-'+i,place_id:'sample-'+i,path:images['./demo-images/'+i+'.jpg'],is_cover:true}] : [])
  data.place_tags=names.map((_,i)=>({place_id:'sample-'+i,tag_id:'tag-'+(i%tags.length)}))
  data.collection_places=[1,5,11].map(i=>({collection_id:'weekend',place_id:'sample-'+i}))
  data.visits=[{id:'visit-demo',place_id:'sample-0',visited_on:'2026-12-19',ordered_menu:'시오 라멘',amount:14000,rating:4.5,review:'다음에는 매운 메뉴를 먹어보기.'}]
  return data
}
