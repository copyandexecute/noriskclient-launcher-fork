const PLACE = /* glsl */ `
uniform vec3 reveal;

attribute vec4 place;
attribute vec4 surface;

varying vec3 vWorld;
varying vec2 vUv;
flat varying float vLayer;
#ifdef COLUMN_TOPS
  centroid varying vec2 vColumn;
#endif

const float DROP = 26.0;
const float FRONT = 16.0;

vec4 placed() {
  vec4 world = modelMatrix * vec4(place.xyz, 1.0);
  float behind = clamp((distance(world.xz, reveal.xy) - reveal.z) / FRONT, 0.0, 1.0);
  world.y -= behind * behind * DROP;
  vWorld = world.xyz;
  vUv = surface.xy / 240.0;
  vLayer = place.w;
  #ifdef COLUMN_TOPS
    vColumn = world.xz - normal.xz * 0.02;
  #endif
  return world;
}
`;

const SHOWN = /* glsl */ `
precision highp sampler2DArray;

uniform sampler2DArray atlas;
uniform vec3 reveal;
uniform float cut;

varying vec3 vWorld;
varying vec2 vUv;
flat varying float vLayer;

#ifdef COLUMN_TOPS
  uniform sampler2D columnTops;
  centroid varying vec2 vColumn;

  float columnTop() {
    return texelFetch(columnTops, clamp(ivec2(floor(vColumn)), ivec2(0), textureSize(columnTops, 0) - 1), 0).r;
  }
#endif

void hideWhatIsAway() {
  #ifdef COLUMN_TOPS
    if (vWorld.y > columnTop() + 0.002) discard;
  #endif
  if (vWorld.y > cut + 0.002 || distance(vWorld.xz, reveal.xy) > reveal.z + 16.0) discard;
}
`;

export const BLOCK_VERTEX = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
${PLACE}
attribute vec4 light;

varying vec3 vLight;
varying vec3 vNormalWorld;
varying float vGlow;

void main() {
  vec4 worldPosition = placed();
  vec3 transformedNormal = normalize(normalMatrix * normal);
  vLight = light.xyz / 255.0;
  vGlow = surface.z / 255.0;
  vNormalWorld = normal;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
  #include <shadowmap_vertex>
}
`;

export const BLOCK_FRAGMENT = /* glsl */ `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${SHOWN}
uniform sampler2D capLayers;
uniform float capSize;
uniform vec3 sunDirection;
uniform vec3 sunColor;
uniform vec3 skyColor;
uniform vec3 fillColor;
uniform vec3 lampColor;
uniform float lampStrength;
uniform float opened;
uniform float sunlight;

varying vec3 vLight;
varying vec3 vNormalWorld;
varying float vGlow;

const vec3 FACE_TONE = vec3(0.74, 1.0, 0.88);

float capLayer(vec2 cell) {
  if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= capSize || cell.y >= capSize) return 0.0;
  vec4 stored = texelFetch(capLayers, ivec2(cell), 0);
  return floor(stored.r * 255.0 + 0.5) + floor(stored.g * 255.0 + 0.5) * 256.0;
}

float rimOf(vec2 at, vec2 cell) {
  vec2 inside = fract(at);
  float rim = 0.0;
  if (inside.x < 0.07) rim += step(capLayer(cell - vec2(1.0, 0.0)), 0.5);
  if (inside.x > 0.93) rim += step(capLayer(cell + vec2(1.0, 0.0)), 0.5);
  if (inside.y < 0.07) rim += step(capLayer(cell - vec2(0.0, 1.0)), 0.5);
  if (inside.y > 0.93) rim += step(capLayer(cell + vec2(0.0, 1.0)), 0.5);
  return min(rim, 1.0);
}

vec3 cutSurface() {
  if (cameraPosition.y <= cut) discard;
  vec3 ray = vWorld - cameraPosition;
  vec2 at = (cameraPosition + ray * ((cut - cameraPosition.y) / ray.y)).xz;
  vec2 cell = floor(at);
  float layer = capLayer(cell);
  if (layer < 0.5) discard;
  vec4 texel = textureLod(atlas, vec3(fract(at), layer - 1.0), 0.0);
  vec3 lit = skyColor * 0.62 + sunColor * 0.2 + fillColor;
  return texel.rgb * mix(0.45, 1.0, texel.a) * lit * (1.0 + rimOf(at, cell) * 0.7);
}

vec3 softened(vec3 color) {
  vec3 over = max(color - 0.75, 0.0);
  return min(color, 0.75) + 0.25 * (1.0 - exp(-over * 3.0));
}

vec3 litSurface(vec3 albedo) {
  vec3 facing = normalize(vNormalWorld);
  float tone = dot(facing * facing, FACE_TONE) * (facing.y < -0.5 ? 0.6 : 1.0);
  float sky = vLight.r * vLight.r * (1.4 - 0.4 * vLight.r);
  float lamp = vLight.g * vLight.g;
  float occlusion = vLight.b;
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    float reached = getShadowMask();
  #else
    float reached = smoothstep(0.6, 1.0, vLight.r);
  #endif
  vec3 indoors = fillColor + (skyColor * 0.42 + sunColor * 0.1) * opened;
  vec3 ambient = max(skyColor * sky, indoors) * tone * occlusion;
  vec3 lamps = lampColor * (lampStrength + (1.0 - sunlight) * 0.5) * lamp * mix(occlusion, 1.0, 0.35) * mix(tone, 1.0, 0.4);
  vec3 sun = sunColor * sunlight * max(dot(facing, sunDirection), 0.0) * reached * mix(occlusion, 1.0, 0.55);
  return mix(albedo * (ambient + lamps + sun), albedo * 1.12, vGlow);
}

void main() {
  hideWhatIsAway();
  vec4 texel = texture(atlas, vec3(vUv, vLayer));
  #ifdef SEE_THROUGH
    gl_FragColor = vec4(softened(litSurface(texel.rgb)), texel.a);
  #else
    if (gl_FrontFacing) {
      if (texel.a < 0.4) discard;
      gl_FragColor = vec4(softened(litSurface(texel.rgb)), 1.0);
    } else {
      #ifdef COLUMN_TOPS
        discard;
      #endif
      gl_FragColor = vec4(softened(cutSurface()), 1.0);
    }
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export const DEPTH_VERTEX = /* glsl */ `
${PLACE}
void main() {
  gl_Position = projectionMatrix * viewMatrix * placed();
}
`;

export const DEPTH_FRAGMENT = /* glsl */ `
#include <packing>
${SHOWN}
void main() {
  hideWhatIsAway();
  if (texture(atlas, vec3(vUv, vLayer)).a < 0.4) discard;
  gl_FragColor = packDepthToRGBA(gl_FragCoord.z);
}
`;

export const HALO_VERTEX = /* glsl */ `
uniform vec3 reveal;
uniform float cut;
uniform float pixels;
#ifdef COLUMN_TOPS
  uniform sampler2D columnTops;
#endif

attribute vec3 tint;

varying vec3 vTint;

const float HALO_SIZE = 1.1;
const float HALO_REACH = 0.7;

void main() {
  vec4 view = viewMatrix * modelMatrix * vec4(position, 1.0);
  vec4 nearer = projectionMatrix * vec4(view.xyz - normalize(view.xyz) * HALO_REACH, 1.0);
  vTint = tint;
  gl_Position = projectionMatrix * view;
  gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  bool shown = position.y < cut && distance(position.xz, reveal.xy) < reveal.z;
  #ifdef COLUMN_TOPS
    shown = shown && position.y < texelFetch(columnTops, ivec2(position.xz), 0).r;
  #endif
  gl_PointSize = shown ? pixels * projectionMatrix[1][1] * HALO_SIZE / -view.z : 0.0;
}
`;

export const HALO_FRAGMENT = /* glsl */ `
uniform float strength;

varying vec3 vTint;

void main() {
  float glow = max(0.0, 1.0 - length(gl_PointCoord - 0.5) * 2.0);
  gl_FragColor = vec4(vTint * glow * glow * strength, 1.0);
  #include <colorspace_fragment>
}
`;
