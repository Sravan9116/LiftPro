import bpy as b,math,os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene;s.render.engine='CYCLES';s.cycles.samples=15;s.cycles.max_bounces=4;s.cycles.use_denoising=False
s.render.resolution_x=1680;s.render.resolution_y=1050;s.render.resolution_percentage=100;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=93
s.view_settings.look='AgX - Medium High Contrast'
def mat(name,c,m=0,r=.35,e=0,grain=None):
 a=b.data.materials.new(name);a.use_nodes=True;t=a.node_tree;p=t.nodes.get('Principled BSDF');i=p.inputs;i['Base Color'].default_value=(*c,1);i['Metallic'].default_value=m;i['Roughness'].default_value=r;i['Emission Color'].default_value=(*c,1);i['Emission Strength'].default_value=e
 if grain:
  def node(k):return t.nodes.new('ShaderNode'+k)
  def link(x,y):t.links.new(x,y)
  v=node('VectorMath');v.operation='MULTIPLY';v.inputs[1].default_value=grain;link(node('TexCoord').outputs['Object'],v.inputs[0]);n=node('TexNoise');n.inputs['Detail'].default_value=7;n.inputs['Distortion'].default_value=1.8;link(v.outputs[0],n.inputs[0]);q=node('ValToRGB');link(n.outputs[0],q.inputs[0])
  for el,f,pos in zip(q.color_ramp.elements,[.22,1.35],[.31,.68]):el.color=(*(x*f for x in c),1);el.position=pos
  link(q.outputs[0],i['Base Color'])
 return a
stone=mat('Basalt',(.085,.084,.08),.1,.42,0,(1,1,1));gold=mat('Champagne',(.68,.42,.2),.84,.24);black=mat('Graphite',(.016,.017,.019),.45);wood=mat('Walnut',(.32,.122,.044),0,.32,0,(8,8,.36));led=mat('Cove',(1,.62,.29),0,.2,6);floor=mat('Honed stone',(.18,.163,.14),.22,.21,0,(1,1,1));silver=mat('Steel',(.54,.56,.59),.85,.21)
def box(x,y,z,w,d,h,a):
 b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=b.context.object;o.dimensions=(w,d,h);b.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(a);v=o.modifiers.new('Edge','BEVEL');v.width=min(.004,min(w,d,h)/4);v.segments=3;o.modifiers.new('Normals','WEIGHTED_NORMAL');return o
def light(x,y,z,p,w,target,c=(1,.76,.53)):
 b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.data.energy=p;o.data.shape='DISK';o.data.size=w;o.data.color=c;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
for j in range(-6,5):
 for k in range(5):box(j*1.25,-.625-k*1.25,-.04,1.248,1.248,.08,floor)
for i in [-1,1]:
 for j in range(6):box(i*(1.46+j*1.1),.09,2,1.095,.18,4,stone)
 for j in range(19):box(i*(1.79+j*.038),-.025,2,.025,.055,4,black)
 box(i*1.753,-.03,2,.012,.04,4,led)
 box(i*.826,0,1.27,.17,.23,2.54,gold);box(i*.737,.08,1.19,.023,.23,2.38,black)
 box(i*.708,.23,1.19,.052,.23,2.38,gold)
 box(i*.8,1.12,1.22,.05,1.6,2.44,gold)
 box(i*.74,1.86,1.2,.022,.04,2.4,led)
 box(i*.71,1.11,.92,.045,1.32,.045,silver)
 light(i*1.32,-.31,3.2,32,.48,(i*1.3,0,1.6))
box(0,.08,3.27,1.82,.16,1.46,stone);box(0,0,2.46,1.82,.23,.16,gold);box(0,.24,2.45,1.48,.3,.15,black)
box(0,1,-.025,1.6,2,.05,floor);box(0,1,2.44,1.6,2,.06,black)
for i in range(5):box(0,.51+i*.3,2.395,1.37,.026,.02,led)
for j in range(-3,4):box(.21*j,1.91,1.2,.206,.06,2.4,wood)
box(0,1.79,.92,1.39,.048,.048,gold)
for i in range(6):box(0,.03*i,.002,1.47,.027,.005,silver)
box(1.13,-.025,1.17,.133,.046,.46,gold);box(1.13,-.052,1.17,.12,.01,.447,black)
for z in [1.06,1.16]:
 b.ops.mesh.primitive_torus_add(major_radius=.029,minor_radius=.002,location=(1.13,-.06,z),rotation=(math.pi/2,0,0));b.context.object.data.materials.append(led)
def label(x,y,z,txt,size):
 b.ops.object.text_add(location=(x,y,z),rotation=(math.pi/2,0,0));a=b.context.object.data;a.body=txt;a.align_x='CENTER';a.align_y='CENTER';a.size=size;a.materials.append(led)
label(1.13,-.06,1.32,'01',.06);box(0,-.12,2.46,.3,.014,.098,black);label(0,-.131,2.46,'^  01',.075)
light(0,1,2.32,65,1,(0,1.6,0));light(-2,-3,3.7,145,3,(0,0,1),(1,.93,.84));light(2.7,-2,2.6,135,1.3,(0,0,1));light(.1,-4,1.6,55,1,(0,0,1))
b.ops.object.camera_add(location=(0,-4.35,1.2),rotation=(math.pi/2,0,0));cam=b.context.object;s.camera=cam;cam.data.lens=27;cam.data.shift_x=-.18
root=os.path.dirname(os.path.abspath(__file__))
def render(name):
 s.render.filepath=root+'/../frontend/images/studio/'+name+'.jpg';b.ops.render.render(write_still=True)
b.ops.wm.save_as_mainfile(filepath=root+'/Lavish.blend')
render('lobby')
cam.data.shift_x=0;cam.location.y=-1.85;cam.data.lens=23;s.render.resolution_x=1120;s.render.resolution_y=1120
render('walnut')
for a,name in [(stone,'basalt'),(silver,'steel')]:
 for o in s.objects:
  if o.type=='MESH' and o.active_material in [wood,stone] and o.location.y>1.8:o.active_material=a
 render(name)
