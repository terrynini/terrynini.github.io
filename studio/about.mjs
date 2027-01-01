// Shared by the Studio form and the local file writer. Only data is editable.
export const aboutId='page/about';
export const aboutFile='src/config/about.json';
export const sections={
  profile:'Profile',research:'Research',experience:'Experience',talks:'Talks',
  honors:'CTF & honors',certificates:'Certifications',education:'Education'
};
export const fields={
  profile:{name:'Display name',fullName:'Full name',avatar:'Avatar URL',x:'X handle',hackerone:'HackerOne URL',bugcrowd:'Bugcrowd URL',bio:'Short bio'},
  research:{label:'Report ID or name',url:'Report link',description:'Description'},
  experience:{role:'Role',company:'Organization',url:'Organization link',date:'Dates'},
  talks:{label:'Event',url:'Event link',detail:'Talk title',separator:'Separator',date:'Date'},
  honors:{label:'Competition',url:'Competition link',detail:'Result',separator:'Separator',date:'Location and date'},
  certificates:{label:'Certificate',url:'Credential link',date:'Dates'},
  images:{src:'Image URL',alt:'Alternative text',width:'Width',height:'Height'},
  education:{school:'School',url:'School link',degree:'Degree',zh:'Chinese name and degree',aliases:'Search aliases',date:'Dates'}
};
export const grouped=key=>key==='research'||key==='honors';
export const separators={space:'Space',comma:'Comma',colon:'Colon'};
const defaults={width:600,height:464};
export function blankRow(key){
  return Object.fromEntries(Object.keys(fields[key]).map(field=>[field,
    field==='separator'?(key==='honors'?'comma':'space'):defaults[field]??'']));
}
function requireValue(ok,message){
  if(!ok)throw Error(message);
}
function validURL(text){
  if(!text)return true;
  if(!/^(https?:\/\/|\/)/i.test(text)||/[\s\\]/.test(text))return false;
  try{
    const url=new URL(text,'https://localhost/');
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password;
  }catch{return false;}
}
function validateRow(key,row,location,preview){
  for(const [field,label] of Object.entries(fields[key])){
    const value=row?.[field],name=location+' · '+label;
    if(field==='hackerone'||field==='bugcrowd'){
      // Older About snapshots predate these optional profile links.
      if(value===undefined||value==='')continue;
      const host=field+'.com';
      requireValue(typeof value==='string'&&validURL(value)&&value.startsWith('https://')&&
        [host,'www.'+host].includes(new URL(value).host),name+' needs an HTTPS link to '+host+'.');
      continue;
    }
    if(field==='width'||field==='height'){
      requireValue(Number.isInteger(value)&&value>0&&value<=16384,name+' must be 1–16384 pixels.');
      continue;
    }
    requireValue(typeof value==='string',name+' must be text.');
    if(['url','avatar','src'].includes(field))requireValue(validURL(value),name+' needs an HTTP(S) URL or a path starting with /.');
    if(field==='x')requireValue(!value||/^@?[\w]{1,15}$/.test(value),'Enter the X handle, e.g. @terrynini38514.');
    if(field==='separator')requireValue(Object.hasOwn(separators,value),'Choose a separator.');
    if(!preview&&field===Object.keys(fields[key])[0])requireValue(value.trim(),name+' is required.');
  }
}
export function packAbout(body,original,preview=false){
  const data=JSON.parse(body);
  validateRow('profile',data.profile,'Profile',preview);
  for(const key of Object.keys(fields).filter(k=>k!=='profile')){
    const name=sections[key]||'Certificate images';
    const validateList=(entries,label)=>{
      requireValue(Array.isArray(entries),'Missing list in '+label);
      entries.forEach((r,i)=>validateRow(key,r,label+' '+(i+1),preview));
    };
    if(!grouped(key)){validateList(data[key],name);continue;}
    requireValue(Array.isArray(data[key]),'Missing groups in '+name);
    for(const group of data[key]){
      requireValue(typeof group.heading==='string'&&(key!=='honors'||typeof group.subheading==='string'),'Invalid heading in '+name);
      validateList(group.entries,group.subheading||group.heading||name);
    }
  }
  if(preview)data.images=data.images.filter(image=>image.src);
  if(JSON.stringify(data)===JSON.stringify(JSON.parse(original)))return original;
  const nl=original.includes('\r\n')?'\r\n':'\n';
  return (JSON.stringify(data,null,2)+'\n').replaceAll('\n',nl);
}
