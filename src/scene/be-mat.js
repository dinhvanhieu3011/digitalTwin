export { opXuong } from './nha-xuong.js';
export { tanGan } from './cay-that.js';

// Nền sa bàn ở chế độ Sơ đồ: lưới tỷ lệ 100 / 500 m.
export function luoiNen(m) {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec2 vGrid;\n' + s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvGrid = (modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = `
      varying vec2 vGrid;
      float gridLine(vec2 p) {
        vec2 w = max(fwidth(p),vec2(.0001));
        vec2 d = abs(fract(p+.5)-.5)/w;
        return (1.-smoothstep(.0,1.1,min(d.x,d.y)))*(1.-smoothstep(.08,.35,max(w.x,w.y)));
      }
    ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= 1.25 - .7*smoothstep(2000.,7500.,length(vGrid));
      diffuseColor.rgb += vec3(.018,.044,.056)*(.33*gridLine(vGrid/100.)+.75*gridLine(vGrid/500.));`);
  };
}
