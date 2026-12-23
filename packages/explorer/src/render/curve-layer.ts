// Draws cubic curves. The graphics card works out the points, so zooming needs no new data.
import { type Accessor, type Color, type DefaultProps, Layer, type LayerProps, project32, type UpdateParameters } from '@deck.gl/core';
import { Model } from '@luma.gl/engine';
import { curvePieces, faded, lineWidth } from '../logic/sizes.js';

export interface CurveLayerProps extends LayerProps {
  /** The first two control points, x, y each, then the last two. */
  getStart?: Accessor<unknown, number[]>;
  getEnd?: Accessor<unknown, number[]>;
  getColor?: Accessor<unknown, Color>;
  /** In scene units. Never drawn thinner than `minWidth`, in pixels. */
  width: number;
  minWidth: number;
  /** Whether many thin lines become paler when zoomed out, so that they do not merge into one. */
  fades: boolean;
}

const defaultProps: DefaultProps<CurveLayerProps> = {
  getStart: { type: 'accessor', value: [0, 0, 0, 0] },
  getEnd: { type: 'accessor', value: [0, 0, 0, 0] },
  getColor: { type: 'accessor', value: [0, 0, 0, 255] },
  width: 0,
  minWidth: 1,
  fades: false,
};

const block = `layout(std140) uniform curveUniforms {
  float width;
  float pieces;
  float opacity;
} curve;
`;
const curveUniforms = {
  name: 'curve', vs: block, fs: block, uniformTypes: { width: 'f32', pieces: 'f32', opacity: 'f32' },
} as const;

const vs = `#version 300 es
#define SHADER_NAME curve-layer-vertex
in vec4 instanceStarts;
in vec4 instanceEnds;
in vec4 instanceColors;
out vec4 vColor;
out float vAcross;

vec2 pointAt(float t) {
  float u = 1.0 - t;
  return u * u * u * instanceStarts.xy + 3.0 * u * u * t * instanceStarts.zw
    + 3.0 * u * t * t * instanceEnds.xy + t * t * t * instanceEnds.zw;
}
vec4 clipAt(float t) {
  return project_position_to_clipspace(vec3(pointAt(t), 0.0), vec3(0.0), vec3(0.0), geometry.position);
}

void main() {
  float t = float(gl_VertexID / 2) / curve.pieces;
  float side = float(gl_VertexID % 2) * 2.0 - 1.0;
  vec4 position = clipAt(t);
  float reach = 0.5 / curve.pieces;
  vec2 along = (clipAt(min(t + reach, 1.0)).xy - clipAt(max(t - reach, 0.0)).xy) * project.viewportSize;
  vec2 direction = length(along) > 0.0 ? normalize(along) : vec2(1.0, 0.0);
  // Half a pixel more on each side, for a smooth rim.
  float halfWidth = curve.width / 2.0 + 0.5;
  vAcross = side * halfWidth;
  gl_Position = position + vec4(project_pixel_size_to_clipspace(vec2(-direction.y, direction.x) * side * halfWidth), 0.0, 0.0);
  vColor = vec4(instanceColors.rgb, instanceColors.a * layer.opacity * curve.opacity);
}
`;

const fs = `#version 300 es
#define SHADER_NAME curve-layer-fragment
precision highp float;
in vec4 vColor;
in float vAcross;
out vec4 fragColor;
void main() {
  float cover = clamp(curve.width / 2.0 + 0.5 - abs(vAcross), 0.0, 1.0);
  if (cover == 0.0) discard;
  fragColor = vec4(vColor.rgb, vColor.a * cover);
}
`;

export class CurveLayer extends Layer<Required<CurveLayerProps>> {
  static override layerName = 'CurveLayer';
  static override defaultProps = defaultProps;
  declare state: { model?: Model };

  override getShaders() {
    return super.getShaders({ vs, fs, modules: [project32, curveUniforms] });
  }

  override initializeState(): void {
    this.getAttributeManager()!.addInstanced({
      instanceStarts: { size: 4, accessor: 'getStart' },
      instanceEnds: { size: 4, accessor: 'getEnd' },
      instanceColors: { size: 4, type: 'unorm8', accessor: 'getColor' },
    });
  }

  override updateState(params: UpdateParameters<this>): void {
    super.updateState(params);
    if (!params.changeFlags.extensionsChanged) return;
    this.state.model?.destroy();
    this.state.model = new Model(this.context.device, {
      ...this.getShaders(),
      id: this.props.id,
      bufferLayout: this.getAttributeManager()!.getBufferLayouts(),
      topology: 'triangle-strip',
      vertexCount: 2,
      isInstanced: true,
    });
    this.getAttributeManager()!.invalidateAll();
  }

  override draw(): void {
    const { width, minWidth, fades } = this.props;
    const { scale } = this.context.viewport;
    const pieces = curvePieces(this.getNumInstances(), scale);
    const model = this.state.model!;
    model.setVertexCount((pieces + 1) * 2);
    const opacity = fades ? faded(width * scale) : 1;
    model.shaderInputs.setProps({ curve: { width: lineWidth(width * scale, minWidth), pieces, opacity } });
    model.draw(this.context.renderPass);
  }
}
