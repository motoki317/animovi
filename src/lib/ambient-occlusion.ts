import { DepthTexture, HalfFloatType, PerspectiveCamera, Scene, Vector2, WebGLRenderTarget, WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

// A quarter per axis leaves more GPU time for tracking than half size at the same sample count.
const AO_SCALE = 0.25

// EffectComposer sizes every pass in backing pixels. Leave the shared scene depth at full size.
class ReducedGTAOPass extends GTAOPass {
  override setSize(width: number, height: number) {
    super.setSize(Math.ceil(width * AO_SCALE), Math.ceil(height * AO_SCALE))
  }
}

export function createAmbientOcclusion(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const size = renderer.getSize(new Vector2())
  const composer = new EffectComposer(renderer, new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples: 4 }))
  // Use the avatar's own depth writes so discarded hair and lashes don't cast occlusion.
  const depthTexture = new DepthTexture(size.x, size.y)
  composer.readBuffer.depthTexture = depthTexture
  const ao = new ReducedGTAOPass(scene, camera, size.x, size.y, { depthTexture })
  // 0.025 shades under the chin and between bangs and forehead; 0.05 adds a wide band and 0.012 barely shows.
  ao.updateGtaoMaterial({ radius: 0.025, thickness: 0.05 })
  // Keep the eight-pixel blur footprint when the denoiser works in smaller buffers.
  ao.updatePdMaterial({ radius: 8 * AO_SCALE })
  // Off still produces the denoised gtaoMap, without a copy and multiply into another MSAA target.
  ao.output = GTAOPass.OUTPUT.Off
  ao.needsSwap = false
  const output = new OutputPass()
  // Only readBuffer has depthTexture. Swapping would separate the scene color from its depth on alternating draws.
  output.needsSwap = false
  output.uniforms.tDepth = { value: depthTexture }
  output.uniforms.tAO = { value: ao.gtaoMap }
  output.uniforms.aoStrength = { value: 0 }
  function replace(anchor: string, code: string) {
    const shader = output.material.fragmentShader
    if (!shader.includes(anchor)) throw new Error(`Unexpected Three.js output shader: missing ${anchor}`)
    output.material.fragmentShader = shader.replace(anchor, code)
  }
  replace('uniform sampler2D tDiffuse;', `$&
    uniform highp sampler2D tDepth;
    uniform sampler2D tAO;
    uniform float aoStrength;`)
  // Darken linear RGB before sRGB conversion. Full-size depth keeps filtered AO off the background.
  replace('gl_FragColor = texture2D( tDiffuse, vUv );', `$&
    float ao = texture2D(tDepth, vUv).r < 1.0 ? texture2D(tAO, vUv).r : 1.0;
    gl_FragColor.rgb *= mix(1.0, ao, aoStrength);`)
  // MSAA partially covers transparent edges. Converting premultiplied RGB directly would brighten them.
  replace(
    'sRGBTransferOETF( gl_FragColor )',
    'vec4(sRGBTransferOETF(vec4(gl_FragColor.rgb / max(gl_FragColor.a, 0.00001), 1.0)).rgb * gl_FragColor.a, gl_FragColor.a)',
  )
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(ao)
  composer.addPass(output)
  composer.setSize(size.x, size.y)
  renderer.info.autoReset = false
  return {
    render(strength: number, dt: number) {
      output.uniforms.aoStrength.value = strength
      renderer.info.reset()
      composer.render(dt)
    },
    resize(width: number, height: number) {
      composer.setPixelRatio(renderer.getPixelRatio())
      composer.setSize(width, height)
    },
    dispose() {
      renderer.info.autoReset = true
      ao.dispose()
      // GTAOPass.dispose() in r187 leaves the GTAO shader allocated.
      ao.gtaoMaterial.dispose()
      output.dispose()
      composer.dispose()
    },
  }
}
