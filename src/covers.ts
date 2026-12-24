import type {Row} from './data'

type Cover = {file:string,alt:string}
const cover=(file:string,alt:string):Cover=>({file:file+'.jpg',alt})
const coffee=[
  cover('coffee-tray','나무 쟁반 위의 커피'),
  cover('cafe-wood','목재로 꾸민 카페'),
  cover('coffee-cup','커피와 잔'),
  cover('cafe-plants','식물이 놓인 카페'),
  cover('coffee-pair','커피 두 잔'),
]
const bakery=[cover('croissant','페이스트리'),cover('bread','갓 구운 빵')]
const dessert=[cover('cheesecake','치즈케이크'),cover('dessert','디저트')]
const noodles=[cover('noodles','면 요리'),cover('pasta','면 요리')]
const korean=cover('korean','한식 한 상')
const dumplings=cover('dumplings','찜기에 담긴 만두')
const nature=cover('landscape','자연 풍경')
const architecture=cover('architecture','건축물 외관')
const room=cover('room','실내 공간')

export function referenceCover(place:Row, category:string|undefined, menus:string[]):Cover {
  const query=[place.name,...menus].join(' ')
  const variant=Array.from(String(place.id)).reduce((hash,c)=>Math.imul(hash,31)+c.charCodeAt(0)|0,0)>>>0
  if(/떡볶이/.test(query)) return cover('tteokbokki','떡볶이')
  if(/젤라또|아이스크림/.test(query)) return cover('gelato','아이스크림')
  if(/타코|퀘사디야/.test(query)) return cover('tacos','타코')
  if(/버거|햄버거/.test(query)) return cover('burger','버거')
  if(/만두|쇼마이/.test(query)) return dumplings
  if(/칼국수|마라탕|도삭면|국수|라멘/.test(query)) return noodles[0]
  if(/파이|타르트|치즈케이크/.test(query)) return dessert[variant%dessert.length]
  if(/빵|도넛|페이스트리/.test(query) || category==='베이커리') return bakery[variant%bakery.length]
  if(category==='카페') return coffee[variant%coffee.length]
  if(category==='디저트') return dessert[variant%dessert.length]
  if(category==='면류') return noodles[variant%noodles.length]
  if(category==='일식' || category==='해산물') return cover('sushi','초밥')
  if(category==='고기') return cover('grill','구운 고기')
  if(category==='양식') return noodles[1]
  if(category==='중식') return dumplings
  if(category==='아시안' || category==='한식' || category==='분식' || category==='국밥') return korean
  if(/여행지|자연경관/.test(query)) return nature
  return place.type_id ? (variant%2===0?architecture:room) : room
}
