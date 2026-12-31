import * as THREE from "three"
import {OrbitControls} from "three/addons/controls/OrbitControls.js"
import type {Project} from "./model3mf"

export function showProject(host:HTMLDivElement,{parts,items,filaments}:Project){
  const scene=new THREE.Scene()
  const root=new THREE.Group()
  const geometries=new Map<string,THREE.BufferGeometry>()
  const positions=new Map<string,THREE.BufferAttribute>()
  const materials=new Map<string,THREE.MeshStandardMaterial>()
  const instances:{mesh:THREE.Mesh;slot?:number}[]=[]
  function add(parent:THREE.Group,ref:Project["items"][number],parentSlot?:number){
    const slot=ref.slot??parentSlot
    const part=parts.get(ref.key)!
    const group=new THREE.Group()
    if(ref.transform){
      const m=ref.transform
      group.matrix.set(m[0],m[3],m[6],m[9],m[1],m[4],m[7],m[10],m[2],m[5],m[8],m[11],0,0,0,1)
      group.matrixAutoUpdate=false
    }
    if(part.positions&&part.indices){
      let attribute=positions.get(ref.key)
      if(!attribute){
        attribute=new THREE.BufferAttribute(part.positions,3)
        positions.set(ref.key,attribute)
      }
      for(const surface of part.surfaces){
        const key=ref.key+":"+surface.start
        let geometry=geometries.get(key)
        if(!geometry){
          geometry=new THREE.BufferGeometry()
          geometry.setAttribute("position",attribute)
          const indices=part.indices.subarray(surface.start,surface.start+surface.count)
          geometry.setIndex(new THREE.BufferAttribute(indices,1))
          // Only include vertices actually used by this color when fitting the camera.
          const bounds=new THREE.Box3(),point=new THREE.Vector3()
          for(const index of indices)bounds.expandByPoint(point.fromBufferAttribute(attribute,index))
          geometry.boundingBox=bounds
          geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere())
          geometries.set(key,geometry)
        }
        const assigned=surface.slot??slot??(!surface.color?part.defaultSlot:undefined)
        const color=(assigned&&filaments.get(assigned))||surface.color||part.color||"#bad6f9"
        let material=materials.get(color)
        if(!material){
          material=new THREE.MeshStandardMaterial({color,flatShading:true,side:THREE.DoubleSide,roughness:.65})
          materials.set(color,material)
        }
        const mesh=new THREE.Mesh(geometry,material)
        instances.push({mesh,slot:assigned})
        group.add(mesh)
      }
    }
    for(const child of part.children)add(group,child,slot)
    parent.add(group)
  }
  for(const item of items)add(root,item)
  root.rotation.x=-Math.PI/2
  function isolate(selected?:number):void{
    const bounds=new THREE.Box3()
    root.scale.setScalar(1)
    root.position.set(0,0,0)
    root.updateMatrixWorld(true)
    for(const {mesh,slot} of instances){
      mesh.visible=selected===undefined||selected===slot
      if(mesh.visible)bounds.expandByObject(mesh)
    }
    const sphere=bounds.getBoundingSphere(new THREE.Sphere())
    if(!Number.isFinite(sphere.radius)||sphere.radius<=0){
      if(selected!==undefined)return isolate()
      throw Error("Empty bounds")
    }
    root.scale.setScalar(1/sphere.radius)
    root.position.copy(sphere.center).multiplyScalar(-1/sphere.radius)
  }
  isolate()
  scene.add(root,new THREE.HemisphereLight(0xffffff,0x8899bb,1.8))
  const key=new THREE.DirectionalLight(0xffffff,2.4)
  key.position.set(4,6,3)
  scene.add(key)
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  host.append(renderer.domElement)
  const camera=new THREE.PerspectiveCamera(40,1,0.01,100)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.minDistance=.15
  controls.maxDistance=24
  const draw=()=>renderer.render(scene,camera)
  function reset(){
    const angle=THREE.MathUtils.degToRad(camera.fov/2)
    const distance=1.06/Math.sin(Math.atan(Math.tan(angle)*Math.min(camera.aspect,1)))
    controls.target.set(0,0,0)
    camera.position.set(.25,1.8,1).setLength(distance)
    controls.update()
    draw()
  }
  function resize(){
    const {clientWidth:w,clientHeight:h}=host
    if(!w||!h)return
    renderer.setSize(w,h)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    reset()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener("change",draw)
  resize()
  return {reset,select(slot?:number){isolate(slot);reset()},dispose(){
    observer.disconnect()
    controls.dispose()
    for(const geometry of geometries.values())geometry.dispose()
    for(const material of materials.values())material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }}
}
