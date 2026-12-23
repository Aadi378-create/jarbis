const CONTINUES = /\b(and|or|but|so|because|since|if|when|while|that|which|who|whose|to|of|in|on|at|by|for|with|from|about|into|onto|over|under|between|through|the|a|an|my|your|his|her|its|our|their|is|are|was|were|be|been|do|does|did|have|has|had|can|could|would|should|will|shall|might|must|like|than|then|as|very|really|just|some|any|all|both|either|neither)$/i
const TITLE = /\b(?:mr|mrs|ms|dr|prof|sr|jr)\.?$/i
const MISSING_TARGET = /(?:^|\s)(?:open|launch|start|search|find|look up|play|look for|go to|show me)(?: (?:it|this|that))?(?: please)?[.!?]?$/i
const SHORT = /^(?:stop|cancel|wait|quiet|hold on|yes|no)[.!?]?$/i
export const MAX_COMMAND_HOLD_MS=6500

export function commandHold(input:string):number {
 const text=input.trim()
 if(!text)return 2200
 if(TITLE.test(text) || MISSING_TARGET.test(text))return 2550
 if(SHORT.test(text))return 0
 if(/[,;:\u2013\u2014-]$/.test(text) || CONTINUES.test(text.replace(/[.!?]+$/,'')))return 2200
 if(text.split(/\s+/).length<=2)return 1800
 return /[.!?]$/.test(text) ? 170 : 450
}