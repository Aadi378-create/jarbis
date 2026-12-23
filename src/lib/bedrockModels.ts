import { verifiedSydneyModels } from './verifiedSydneyModels'
export type BedrockModel = { label: string; id: string; region: string; route: 'runtime' | 'mantle' | 'mantle-openai' | 'runtime-claude' | 'mantle-claude' }
export const MAX_BEDROCK_MODELS=40
const catalogRevision='sydney-live-2026-12-12-v1'
const storageKey = 'jarvis-bedrock-models-v1'
export const validModel = (v: BedrockModel) => typeof v?.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/.test(v.id) && typeof v.region === 'string' && /^[a-z]{2}(?:-[a-z0-9]+)+-\d+$/.test(v.region) && ['runtime','mantle','mantle-openai','runtime-claude','mantle-claude'].includes(v.route) && typeof v.label === 'string' && !!v.label.trim() && v.label.length <= 60
export const profileKey = (m: BedrockModel) => [m.region,m.route,m.id].join('|')
export function getBedrockModels():{models:BedrockModel[];selected:string} {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || '{}')
    if(data.catalogRevision!==catalogRevision){
      const models:BedrockModel[]=verifiedSydneyModels.map(m=>({...m}))
      const selected=profileKey(models[0])
      try{localStorage.setItem(storageKey,JSON.stringify({catalogRevision,models,selected}))}catch{}
      return {models,selected}
    }
    const models:BedrockModel[] = Array.isArray(data.models)?data.models.filter(validModel).slice(0,MAX_BEDROCK_MODELS):[]
    return {models,selected:models.some(m=>profileKey(m)===data.selected)?data.selected:(models[0]?profileKey(models[0]):'')}
  } catch { const models=verifiedSydneyModels.map(m=>({...m}));return {models,selected:profileKey(models[0])} }
}
export function saveBedrockModels(models:BedrockModel[],selected:string) {
  localStorage.setItem(storageKey,JSON.stringify({catalogRevision,models,selected}))
}
export function activeBedrockModel() {
  const {models,selected}=getBedrockModels()
  return models.find(m=>profileKey(m)===selected)
}
