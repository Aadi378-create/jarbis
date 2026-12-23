import { Canvas } from '@react-three/fiber'
import { Center } from '@react-three/drei'
import { Component, useEffect, useRef, useState, type ChangeEvent, type PointerEvent, type ReactNode } from 'react'
import { LoadingManager, Box3, Vector3, type Object3D, type Material, type Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { modelDrag, HOME_ROTATION, type DragInput, type RotationState } from '../lib/modelDrag.mjs'
import { useStore } from '../store'

function disposeModel(model: Object3D) {
  const disposed = new Set<object>()
  model.traverse((object) => {
    const renderable = object as Object3D & { geometry?: { dispose():void }; material?: Material | Material[] }
    if (renderable.geometry && !disposed.has(renderable.geometry)) {
      disposed.add(renderable.geometry); renderable.geometry.dispose()
    }
    const materials = Array.isArray(renderable.material) ? renderable.material : [renderable.material]
    for (const material of materials) {
      if (!material || disposed.has(material)) continue
      disposed.add(material)
      for (const value of Object.values(material)) {
        if (!value || !(value as Texture).isTexture || disposed.has(value as object)) continue
        disposed.add(value as object); (value as Texture).dispose()
      }
      material.dispose()
    }
  })
}

function loadLocalModel(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  if (view.byteLength < 20 || view.getUint32(0,true) !== 0x46546c67 || view.getUint32(4,true) !== 2 || view.getUint32(8,true) !== view.byteLength || view.getUint32(16,true) !== 0x4e4f534a) throw Error('Choose a valid GLB 2.0 file.')
  const jsonSize = view.getUint32(12,true)
  if (jsonSize<2 || jsonSize>4*1024*1024 || 20+jsonSize>view.byteLength) throw Error('The GLB model data is invalid or too large.')
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonSize)))
  if ((model.buffers??[]).some((b:{uri?:string})=>b.uri) || (model.images??[]).some((i:{uri?:string})=>i.uri)) throw Error('Export a self-contained GLB with its textures and buffers embedded.')
  const manager=new LoadingManager()
  manager.setURLModifier(url=>{
    if (url.startsWith('blob:') || url.startsWith('data:')) return url
    throw Error('The viewer does not fetch external model resources.')
  })
  return new GLTFLoader(manager).parseAsync(buffer,'')
}
function Reactor() {
  return <>
    <mesh><cylinderGeometry args={[0.76,0.76,0.27,48]} /><meshStandardMaterial color="#1a2936" metalness={.8} roughness={.32} /></mesh>
    <mesh position={[0,.18,0]} rotation={[Math.PI/2,0,0]}>
      <torusGeometry args={[.66,.055,12,48]} /><meshStandardMaterial color="#4ffaff" emissive="#16b2e6" emissiveIntensity={1.5}/>
    </mesh>
    <mesh position={[0,.19,0]} rotation={[Math.PI/2,0,0]}>
      <torusGeometry args={[.35,.047,12,40]} /><meshStandardMaterial color="#c1f9ff" emissive="#26a2cd" emissiveIntensity={1.3}/>
    </mesh>
    <mesh position={[0,.18,0]}><cylinderGeometry args={[.21,.21,.045,6]}/><meshStandardMaterial color="#fff0bc" emissive="#e9962b" emissiveIntensity={.9} /></mesh>
    {Array.from({length:8},(_,i)=>{const a=i*Math.PI/4
      return <mesh key={i} position={[Math.cos(a)*.52,.16,Math.sin(a)*.52]} rotation={[0,-a,0]}>
        <boxGeometry args={[.135,.045,.08]}/><meshStandardMaterial color="#e1b070" metalness={.72} roughness={.36}/>
      </mesh>
    })}
  </>
}
class ViewBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?<p role="status">3D graphics could not start on this device.</p>:this.props.children}
}
const initial: RotationState={...HOME_ROTATION,drag:null}
const handId=(id:number)=>id===9000||id===9001

export function ModelWorkbench({close}:{close:()=>void}) {
  const [state,setState]=useState<RotationState>(initial)
  const [custom,setCustom]=useState<{object:Object3D;label:string;scale:number}|null>(null)
  const [status,setStatus]=useState('')
  const [loading,setLoading]=useState(false)
  const gestures=useStore(s=>s.gestures)
  const control=useRef<HTMLDivElement>(null)
  const modelRef=useRef<typeof custom>(null)
  const request=useRef(0)
  const apply=(ev:DragInput)=>setState(before=>modelDrag(before,ev))
  const reset=()=>apply({kind:'reset',id:-1,x:0,y:0})
  useEffect(()=>{
    control.current?.focus({preventScroll:true})
    return ()=>{request.current++;if(modelRef.current)disposeModel(modelRef.current.object)}
  },[])
  useEffect(()=>{if(!gestures)setState(s=>s.drag&&handId(s.drag.id)?{...s,drag:null}:s)},[gestures])
  function input(e:PointerEvent<HTMLDivElement>,kind:DragInput['kind']) {
    const fromHand=handId(e.pointerId)
    if(fromHand&&!gestures) return
    if(kind==='down') {
      if(e.button!==0)return
      if(!fromHand) {
        e.preventDefault()
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* Already released. */ }
      }
    }
    apply({kind,id:e.pointerId,x:e.clientX,y:e.clientY,latched:fromHand})
  }
  async function openFile(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0]
    event.target.value=''
    if(!file)return
    if(!file.name.toLowerCase().endsWith('.glb') || file.size > 25*1024*1024) {
      setStatus('Choose a self-contained .glb file up to 25 MB.')
      return
    }
    const next=++request.current
    setLoading(true);setStatus('Loading local model…')
    let object:Object3D|undefined
    try {
      const asset=await loadLocalModel(await file.arrayBuffer())
      object=asset.scene
      if(next!==request.current){disposeModel(object);return}
      const extent=new Box3().setFromObject(object).getSize(new Vector3())
      const size=Math.max(extent.x,extent.y,extent.z)
      if(!Number.isFinite(size)||size<1e-12)throw Error('The file does not contain a visible model.')
      const value={object,label:file.name,scale:1.8/size}
      if(modelRef.current)disposeModel(modelRef.current.object)
      modelRef.current=value;setCustom(value);setStatus('');reset()
    } catch (e) {
      if(object&&object!==modelRef.current?.object)disposeModel(object)
      if(next===request.current) setStatus(e instanceof Error?e.message:'Could not load the local model.')
    } finally { if(next===request.current)setLoading(false) }
  }
  return <section className="model-workbench" aria-label="3D model workbench" onKeyDown={e=>{
    if(e.key==='Escape'){ e.preventDefault();e.stopPropagation();close() }
  }}>
    <header><div><strong>3D WORKBENCH</strong><span>{custom?.label??'Arc reactor'}</span></div>
      <button type="button" onClick={close} aria-label="Close 3D workbench">Close</button></header>
    <div className="model-workbench-controls">
      <label>Open local .glb<input aria-label="Open local GLB model" type="file" accept=".glb,model/gltf-binary" onChange={openFile} disabled={loading}/></label>
      <button type="button" onClick={reset}>Reset view</button>
      <button type="button" onClick={()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'g'}))} aria-pressed={gestures}>{gestures?'Turn camera off':'Enable camera gestures'}</button>
    </div>
    <div ref={control} className="model-workbench-view" role="region" aria-label="Rotate 3D model" tabIndex={0}
      data-yaw={state.yaw.toFixed(4)} data-pitch={state.pitch.toFixed(4)} data-dragging={Boolean(state.drag)}
      onPointerDown={e=>input(e,'down')} onPointerMove={e=>input(e,'move')}
      onPointerUp={e=>input(e,'end')} onPointerCancel={e=>input(e,'end')} onLostPointerCapture={e=>input(e,'end')}
      onKeyDown={e=>{
        const direction:Record<string,[number,number]>={ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,-.13],ArrowDown:[0,.13]}
        const offset=direction[e.key]
        if(!offset)return
        e.preventDefault();e.stopPropagation()
        setState(s=>({...s,yaw:Math.atan2(Math.sin(s.yaw+offset[0]),Math.cos(s.yaw+offset[0])),pitch:Math.max(-1.41,Math.min(1.41,s.pitch+offset[1]))}))
      }}
    >
      <ViewBoundary>
        <Canvas aria-hidden="true" dpr={1} gl={{antialias:true,alpha:true}} camera={{position:[0,1.25,3.3],fov:43}} frameloop="demand" fallback={<p>3D graphics are unavailable in this browser.</p>}>
          <ambientLight intensity={1.35}/><directionalLight color="#d9f8ff" position={[2,4,3]} intensity={3}/><directionalLight color="#57abc5" position={[-2,-1,-3]} intensity={1.4}/>
          <group rotation={[state.pitch,state.yaw,0]}>
            {custom?<group scale={custom.scale}><Center><primitive key={custom.object.uuid} object={custom.object}/></Center></group>:<Reactor/>}
          </group>
        </Canvas>
      </ViewBoundary>
    </div>
    <p>{gestures?'Camera on · Point at the model, pinch thumb and index finger, move to rotate, then release. Press G to turn the camera off.':'Camera off · Drag the model or use arrow keys. Turn on camera gestures to rotate with a pinch.'}</p>
    <small>Gesture processing and model files stay on this device.</small>
    {status&&<p role="status">{status}</p>}
  </section>
}
