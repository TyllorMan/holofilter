export const VERT = `#version 300 es
out vec2 uv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=vec2(p.x,1.-p.y); gl_Position=vec4(p*2.-1.,0,1); }`;

export const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D img, mask, teeth;
uniform vec4 mouth; // eixo horizontal, largura e abertura relativa
uniform vec2 seam[11];
uniform bool rounded;
uniform vec4 crop;      // x,y,w,h do recorte em coordenadas do vídeo
uniform float mirror, time;
uniform int style, count;
uniform vec4 lens[4];   // centro.xy, raio, força (>0 aumenta)
uniform vec3 swirl;     // raio, ângulo, -
uniform vec3 tint, tone;
uniform bool deform;
uniform vec4 regions[12];
uniform vec2 offsets[12], vertical;

vec2 src(vec2 p){ if(mirror>.5) p.x=1.-p.x; return crop.xy+p*crop.zw; }
vec3 c(vec2 p){ return texture(img,src(p)).rgb; }
float inside(vec2 q){ return step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.); }
float m(vec2 p){ vec2 q=src(p); return smoothstep(.45,.8,texture(mask,q).r)*inside(q); }
float lum(vec3 v){ return dot(v,vec3(.299,.587,.114)); }
vec2 warp(vec2 p){
  if(deform){
    // Mapeamento inverso com queda suave até a borda de cada região.
    vec2 delta=vec2(0.);
    for(int i=0;i<12;i++){
      vec4 region=regions[i];
      if(region.z<=0.) break;
      vec2 d=p-region.xy;
      float weight=max(0.,1.-dot(d,d)/(region.z*region.z));
      delta+=(offsets[i]+vertical*dot(d,vertical)*region.w)*weight*weight;
    }
    return p-delta;
  }
  for(int i=0;i<count;i++){
    vec2 d=p-lens[i].xy; float r=length(d)/lens[i].z;
    if(r<1.){ float k=(1.-r*r); p=lens[i].xy+d*(1.-lens[i].w*k*k); }
  }
  if(swirl.x>0.){
    vec2 d=p-lens[0].xy; float r=length(d)/swirl.x;
    if(r<1.){ float a=swirl.y*(1.-r)*(1.-r),s=sin(a),k=cos(a); p=lens[0].xy+mat2(k,s,-s,k)*d; }
  }
  return p;
}
// Trabalha nas coordenadas originais, após desfazer o movimento do rosto.
vec4 openLips(inout vec2 p){
  vec2 axis=mouth.xy, down=vec2(-axis.y,axis.x);
  float w=mouth.z;
  float along=dot(p-seam[0],axis)/w;
  if(along<=0. || along>=1. || abs(dot(p-seam[5],down))>.65*w) return vec4(0.);
  vec2 line=seam[0];
  for(int i=1;i<=10;i++){
    vec2 stepAlong=seam[i]-seam[i-1];
    float t=dot(p-seam[i-1],axis)/max(.00001,dot(stepAlong,axis));
    line=mix(seam[i-1],seam[i],clamp(t,0.,1.));
    if(t<=1.) break;
  }
  float side=2.*along-1., d=dot(p-line,down)/w;
  float span=max(0.,1.-side*side);
  float gap=mouth.w*(rounded ? span*span : span);
  float upper=gap*(rounded ? .20 : .53), lower=gap-upper;
  float distanceToEdge=min(d+upper,lower-d);
  float shift=d<0. ? -upper : lower;
  p-=down*w*shift*(1.-smoothstep(0.,.33,-distanceToEdge));

  // Somente esmalte e sombra interna. Mantém os lábios da câmera.
  float pixel=1./(w*768.);
  if(distanceToEdge < -pixel) return vec4(0.);
  float depth=(d+upper)/max(gap,.0001);
  float row=clamp(depth*max(1.,mouth.w/(rounded ? .102 : .142)),0.,1.);
  float v=mix(.397-.06*side*side,.793-.37*side*side,row);
  vec3 enamel=texture(teeth,vec2(.5+.46*side,v)).rgb;
  float light=lum(c(line-down*w*.25));
  enamel*=clamp(.46+light*.94,.48,1.12)*(.52+.48*span);
  enamel*=.61+.39*smoothstep(0.,.028,distanceToEdge);
  vec3 interior=mix(enamel,vec3(.105,.035,.032),smoothstep(.93,1.,row));
  float alpha=smoothstep(-pixel,pixel,distanceToEdge)*smoothstep(0.,.025,gap);
  return vec4(interior,alpha);
}

vec3 soft(vec2 p,float e){
  vec3 mid=c(p),sum=mid; float w=1.;
  for(int i=0;i<12;i++){
    float a=float(i)*2.3999, r=e*(1.+float(i)*.35);
    vec3 s=c(p+vec2(cos(a),sin(a))*r); vec3 d=s-mid; float k=exp(-dot(d,d)*45.);
    sum+=s*k; w+=k;
  }
  return sum/w;
}
float edge(vec2 p,float e){
  float a=lum(c(p+vec2(-e,-e))),b=lum(c(p+vec2(0,-e))),d=lum(c(p+vec2(e,-e)));
  float f=lum(c(p+vec2(-e,0))),g=lum(c(p+vec2(e,0)));
  float h=lum(c(p+vec2(-e,e))),i=lum(c(p+vec2(0,e))),j=lum(c(p+vec2(e,e)));
  return length(vec2(d+2.*g+j-a-2.*f-h, h+2.*i+j-a-2.*b-d));
}
vec3 toon(vec2 p){
  vec3 v=soft(p,.0028); float l=max(lum(v),.001);
  float q=(floor(pow(l,.8)*5.)+.6)/5.;
  v=v/l*q; v=mix(vec3(lum(v)),v,1.45);
  return v*(1.-smoothstep(.22,.5,edge(p,.0022)));
}
void main(){
  vec2 p=uv;
  if(style==5) p=(floor(p*72.)+.5)/72.;
  float g=0.;
  if(style==6){
    float row=floor(p.y*28.), t=floor(time*9.);
    float n=fract(sin(row*12.99+t*78.23)*43758.5);
    g=(n>.82?(n-.9)*.9:0.); p.x+=g;
  }
  p=warp(p);
  vec4 lips=vec4(0.);
  if(mouth.w>0.) lips=openLips(p);
  float a=m(p); vec3 v;
  if(style==0) v=mix(c(p),lips.rgb,lips.a);
  else if(style==1) v=toon(p);
  else if(style==2){
    float l=lum(toon(p)), scan=.72+.28*sin(uv.y*520.-time*7.);
    float rim=1.-smoothstep(.0,.9,m(p+vec2(.012,0))*m(p-vec2(.012,0))*m(p-vec2(0,.012)));
    v=mix(vec3(0.,.12,.3),vec3(.45,1.,1.),l*1.25)*scan+vec3(.1,.7,1.)*rim*.7;
    v*=.94+.06*sin(time*31.);
  }
  else if(style==3){
    float e=smoothstep(.1,.55,edge(p,.003));
    vec3 h=.5+.5*cos(6.283*(uv.y*.8+time*.12+vec3(0.,.33,.67)));
    v=h*e*1.5+h*.07;
  }
  else if(style==4){
    float l=clamp(lum(soft(p,.004))*1.15,0.,1.);
    v=clamp(vec3(l*3.-.9, l<.35?l*.6:(l-.35)*1.9, l<.4?.25+l*1.7:1.6-l*2.6),0.,1.);
    if(l>.85) v=mix(v,vec3(1.),(l-.85)*5.);
  }
  else if(style==5) v=floor(c(p)*6.+.5)/6.;
  else if(style==6){
    float s=.008+abs(g)*.3; vec3 x=toon(p);
    v=vec3(toon(p+vec2(s,0)).r,x.g,toon(p-vec2(s,0)).b);
    v*=.85+.15*sin(uv.y*700.);
  }
  else v=vec3(.0,.06,.1)+vec3(.0,.18,.24)*lum(toon(p));
  if(style!=0) v=clamp(v+tint*(.35+lum(v)),0.,1.);
  // Preserva preto, branco e transparência das quatro projeções.
  v+=4.*v*(1.-v)*tone;
  o=vec4(v*a,a);
}`;
