import {useState} from 'react'
import {getBedrockModels,saveBedrockModels,MAX_BEDROCK_MODELS,profileKey,validModel,type BedrockModel} from '../lib/bedrockModels'

const blank:BedrockModel={label:'',id:'',region:'ap-southeast-2',route:'mantle'}
export function ModelPicker({disabled}:{disabled:boolean}) {
  if(new URLSearchParams(window.location.search).get('local')==='1')return <div className="bedrock-picker">Local / offline text (no API key, no device actions)</div>
  return <BedrockPicker disabled={disabled}/>
}
function BedrockPicker({disabled}:{disabled:boolean}) {
  const [data,setData]=useState(getBedrockModels)
  const [open,setOpen]=useState(()=>!data.models.length)
  const [draft,setDraft]=useState<BedrockModel>(blank)
  const [error,setError]=useState('')
  const [editing,setEditing]=useState('')
  const persist=(models:BedrockModel[],selected:string)=>{try{saveBedrockModels(models,selected);setData({models,selected});return true}catch{setError('Model settings could not be saved in this window.');return false}}
  function add(){
    const item={...draft,label:draft.label.trim(),id:draft.id.trim(),region:draft.region.trim().toLowerCase()}
    if(!validModel(item)){setError('Enter a display name, exact AWS model ID, and region.');return}
    const k=profileKey(item)
    if(data.models.some(x=>profileKey(x)===k&&k!==editing)){setError('That model is already in the menu.');return}
    if(!editing&&data.models.length>=MAX_BEDROCK_MODELS){setError('Remove one model before adding another.');return}
    const models=editing?data.models.map(m=>profileKey(m)===editing?item:m):[...data.models,item]
    if(persist(models,data.selected===editing||!data.selected?k:data.selected)){setDraft({...blank,region:item.region});setEditing('');setError('')}
  }
  return <div className="bedrock-picker">
    <label>Model <select aria-label="Bedrock model" value={data.selected} disabled={disabled||!data.models.length} onChange={e=>persist(data.models,e.target.value)}>
      {!data.models.length&&<option value="">Add a Bedrock model</option>}
      {data.models.map(m=><option key={profileKey(m)} value={profileKey(m)}>{m.label}</option>)}
    </select></label>{' '}
    <button type="button" disabled={disabled} onClick={()=>setOpen(!open)} aria-expanded={open}>Manage models</button>
    {open&&<div aria-label="Manage Bedrock models">
      <p>{data.models.length} saved models. The Sydney shortlist passed two live prompts. To add another model, enter its exact AWS ID.</p>
      <div style={{maxHeight:200,overflowY:"auto"}}>{data.models.map(m=><div key={profileKey(m)}>{m.label}{' '}
        <button type="button" disabled={disabled} onClick={()=>{setDraft(m);setEditing(profileKey(m));setError('')}}>Edit {m.label}</button>{' '}
        <button type="button" disabled={disabled} onClick={()=>{const remaining=data.models.filter(x=>profileKey(x)!==profileKey(m));persist(remaining,data.selected===profileKey(m)?(remaining[0]?profileKey(remaining[0]):''):data.selected);if(editing===profileKey(m)){setEditing('');setDraft(blank)}}}>Remove {m.label}</button>
      </div>)}</div>
      <label>Display name <input value={draft.label} maxLength={60} onChange={e=>setDraft({...draft,label:e.target.value})}/></label>
      <label>AWS model ID <input value={draft.id} maxLength={256} onChange={e=>setDraft({...draft,id:e.target.value})}/></label>
      <label>AWS region <input value={draft.region} maxLength={35} onChange={e=>setDraft({...draft,region:e.target.value})}/></label>
      <label>API endpoint <select value={draft.route} onChange={e=>setDraft({...draft,route:e.target.value as BedrockModel['route']})}><option value="runtime">Bedrock Runtime /openai/v1</option><option value="mantle">Bedrock Mantle /v1</option><option value="mantle-openai">Bedrock Mantle /openai/v1</option><option value="runtime-claude">Claude Messages · Runtime</option><option value="mantle-claude">Claude Messages · Mantle</option></select></label>
      <button type="button" disabled={disabled} onClick={add}>{editing?'Save model':'Add model'}</button>
      {error&&<p role="alert">{error}</p>}
    </div>}
  </div>
}
