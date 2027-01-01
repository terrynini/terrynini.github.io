const key=document.querySelector('meta[name=session]').content;
export const media=(id,name)=>'/media?'+new URLSearchParams({k:key,id,name});
export const imageURL=(id,src)=>src?.startsWith('./')?media(id,src.split('/').pop()):'';
export async function api(route,input={}) {
  const response=await fetch('/'+route,{method:'POST',headers:{'X-Studio':key},
    body:input instanceof File ? input : JSON.stringify(input)});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Request failed');
  return result;
}
export const video=name=>/\.(mp4|webm|mov)$/i.test(name);
export function snippet({ref,name},post) {
  if(ref.startsWith('./'))return post?'<Image src="'+ref+'" alt="" />':'![]('+ref+')';
  return video(name)?'<video width="100%" src="'+ref+'" controls></video>':'['+name+']('+ref+')';
}
