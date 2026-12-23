const xml=(value)=>String(value).replace(/[&<>"']/g,(char)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]))
export function design(template) {
  const inputs=[],gates=[],outputs=[]
  const gate=(id,op,...from)=>{gates.push({id,op,from});return id}
  const xor=(id,a,b)=>gate(id,'and',gate(id+'_or','or',a,b),gate(id+'_not','not',gate(id+'_and','and',a,b)))
  const full=(id,a,b,c)=>{const x=xor(id+'_x',a,b);return {sum:xor(id+'_sum',x,c),carry:gate(id+'_carry','or',gate(id+'_ab','and',a,b),gate(id+'_xc','and',x,c))}}
  if(template==='half_adder'){inputs.push('A','B');outputs.push({name:'Sum',from:xor('sum','A','B')},{name:'Carry',from:gate('carry','and','A','B')})}
  else if(template==='full_adder'){inputs.push('A','B','Cin');const f=full('fa','A','B','Cin');outputs.push({name:'Sum',from:f.sum},{name:'Cout',from:f.carry})}
  else if(template==='ripple_adder_4bit'){
    for(let i=0;i<4;i++)inputs.push('A'+i,'B'+i);inputs.push('Cin');let carry='Cin'
    for(let i=0;i<4;i++){const f=full('bit'+i,'A'+i,'B'+i,carry);outputs.push({name:'S'+i,from:f.sum});carry=f.carry}outputs.push({name:'Cout',from:carry})
  }else throw new Error('Unknown circuit template.')
  return {inputs,gates,outputs}
}
export function buildCircuit(netlist) {
  const {inputs,gates,outputs}=netlist
  if(inputs.length<1||inputs.length>10||gates.length>80||!outputs.length||outputs.length>16)throw new Error('Use 1-10 single-bit inputs, at most 80 gates and 1-16 outputs.')
  const known=new Set(),id=/^[A-Za-z][A-Za-z0-9_]{0,47}$/
  for(const name of inputs){if(!id.test(name)||known.has(name))throw new Error('Input names must be unique identifiers.');known.add(name)}
  for(const gate of gates){
    if(!id.test(gate.id)||known.has(gate.id)||!['and','or','not'].includes(gate.op))throw new Error('Invalid gate identifier or type.')
    if(gate.from.length!==(gate.op==='not'?1:2)||gate.from.some((name)=>!known.has(name)))throw new Error('Gates must be listed in dependency order with valid inputs; feedback loops are not supported.')
    known.add(gate.id)
  }
  if(outputs.some((output)=>!id.test(output.name)||!known.has(output.from))||new Set(outputs.map((o)=>o.name)).size!==outputs.length)throw new Error('Invalid or duplicate output pin.')
  const parts=['<?xml version="1.0" encoding="UTF-8"?>','<project source="2.7.1" version="1.0"><lib desc="#Wiring" name="0"/><lib desc="#Gates" name="1"/><main name="main"/><circuit name="main">']
  const comp=(lib,name,x,y,attrs)=>parts.push(`<comp lib="${lib}" name="${name}" loc="(${x},${y})">${Object.entries(attrs).map(([key,value])=>`<a name="${key}" val="${xml(value)}"/>`).join('')}</comp>`)
  const wire=(x,y,x2,y2)=>parts.push(`<wire from="(${x},${y})" to="(${x2},${y2})"/>`)
  const tunnel=(name,x,y,facing)=>comp(0,'Tunnel',x,y,{label:name,facing})
  inputs.forEach((name,index)=>{const y=100+index*70;comp(0,'Pin',80,y,{label:name,tristate:false,facing:'east'});wire(80,y,130,y);tunnel(name,130,y,'west')})
  gates.forEach((gate,index)=>{
    const x=400+(index%4)*270,y=120+Math.floor(index/4)*150
    comp(1,gate.op==='and'?'AND Gate':gate.op==='or'?'OR Gate':'NOT Gate',x,y,{size:30,...(gate.op==='not'?{}:{inputs:2}),label:gate.id})
    gate.from.forEach((name,i)=>{const yy=y+(gate.op==='not'?0:i===0?-10:10);tunnel(name,x-90,yy,'east');wire(x-90,yy,x-30,yy)})
    wire(x,y,x+40,y);tunnel(gate.id,x+40,y,'west')
  })
  const outputX=1500
  outputs.forEach((output,index)=>{const y=100+index*70;tunnel(output.from,outputX-60,y,'east');wire(outputX-60,y,outputX,y);comp(0,'Pin',outputX,y,{label:output.name,output:true,tristate:false,facing:'west'})})
  parts.push('</circuit></project>')
  const rows=[]
  for(let bits=0;bits<2**inputs.length;bits++){
    const values=Object.fromEntries(inputs.map((name,i)=>[name,(bits>>i)&1]))
    for(const gate of gates){const [a,b]=gate.from.map((name)=>values[name]);values[gate.id]=gate.op==='and'?a&b:gate.op==='or'?a|b:1-a}
    rows.push([...inputs.map((name)=>values[name]),...outputs.map((output)=>values[output.from])])
  }
  return {circ:parts.join('\n'),csv:[inputs.concat(outputs.map((o)=>o.name)).join(','),...rows.map((row)=>row.join(','))].join('\n'),rows}
}
