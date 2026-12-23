// Draws nodes as ovals and boxes of their own size, or as dots when they are too small for that.
import { type Accessor, type Color, type DefaultProps, Layer, type LayerProps, project32, type UpdateParameters } from '@deck.gl/core';
import { Model } from '@luma.gl/engine';
import { lineWidth } from '../logic/sizes.js';

export interface NodeLayerProps extends LayerProps {
  getPosition?: Accessor<unknown, number[]>;
  /** Width and height in scene units. */
  getSize?: Accessor<unknown, number[]>;
  /** An `OUTLINE`. */
  getOutline?: Accessor<unknown, number>;
  getFillColor?: Accessor<unknown, Color>;
  getLineColor?: Accessor<unknown, Color>;
  /** In scene units. The rest is in pixels. */
  lineWidth: number;
  minLineWidth: number;
  /** Space between a node and the line around it. */
  gap: number;
  minRadius: number;
  /** Nodes smaller than this are filled with one color. */
  dotRadius: number;
}

const defaultProps: DefaultProps<NodeLayerProps> = {
  getPosition: { type: 'accessor', value: [0, 0] },
  getSize: { type: 'accessor', value: [0, 0] },
  getOutline: { type: 'accessor', value: 0 },
  getFillColor: { type: 'accessor', value: [0, 0, 0, 0] },
  getLineColor: { type: 'accessor', value: [0, 0, 0, 255] },
  lineWidth: 0,
  minLineWidth: 1,
  gap: 0,
  minRadius: 0,
  dotRadius: 0,
};

const block = `layout(std140) uniform nodeUniforms {
  float scale;
  float lineWidth;
  float gap;
  float minRadius;
  float dotRadius;
} node;
`;
const nodeUniforms = {
  name: 'node', vs: block, fs: block,
  uniformTypes: { scale: 'f32', lineWidth: 'f32', gap: 'f32', minRadius: 'f32', dotRadius: 'f32' },
} as const;

const vs = `#version 300 es
#define SHADER_NAME node-layer-vertex
in vec2 instancePositions;
in vec2 instanceSizes;
in float instanceOutlines;
in vec4 instanceFillColors;
in vec4 instanceLineColors;
out vec4 vFill;
out vec4 vLine;
out vec2 vOffset;
flat out vec2 vRadius;
flat out float vOutline;

void main() {
  vec2 corner = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.0 - 1.0;
  vRadius = max(instanceSizes * node.scale / 2.0 + node.gap, vec2(node.minRadius));
  vOffset = corner * (vRadius + node.lineWidth / 2.0 + 1.0);
  vOutline = instanceOutlines;
  vFill = vec4(instanceFillColors.rgb, instanceFillColors.a * layer.opacity);
  vLine = vec4(instanceLineColors.rgb, instanceLineColors.a * layer.opacity);
  gl_Position = project_position_to_clipspace(vec3(instancePositions, 0.0), vec3(0.0), vec3(0.0), geometry.position)
    + vec4(project_pixel_size_to_clipspace(vOffset), 0.0, 0.0);
}
`;

const fs = `#version 300 es
#define SHADER_NAME node-layer-fragment
precision highp float;
in vec4 vFill;
in vec4 vLine;
in vec2 vOffset;
flat in vec2 vRadius;
flat in float vOutline;
out vec4 fragColor;

// Pixels outside the outline, or negative inside it.
float distanceToOutline() {
  if (vOutline > 0.5) {
    vec2 beyond = abs(vOffset) - vRadius;
    return max(beyond.x, beyond.y);
  }
  vec2 unit = vOffset / vRadius;
  float reach = length(unit);
  // Close to the rim this is the distance along the slope, which is what a line of even width needs.
  return reach == 0.0 ? -min(vRadius.x, vRadius.y) : reach * (reach - 1.0) / length(unit / vRadius);
}

void main() {
  float distance = distanceToOutline();
  float inside = clamp(0.5 - distance, 0.0, 1.0);
  if (min(vRadius.x, vRadius.y) < node.dotRadius) {
    vec4 color = vFill.a > 0.0 ? vFill : vLine;
    fragColor = vec4(color.rgb, color.a * inside);
  } else {
    // A node without an outline shows a pale block where its text is.
    float line = vOutline > 1.5 ? 0.0 : clamp(node.lineWidth / 2.0 + 0.5 - abs(distance), 0.0, 1.0);
    vec4 fill = vOutline > 1.5 && vFill.a == 0.0 ? vec4(vLine.rgb, vLine.a * 0.15) : vFill;
    float fillAlpha = fill.a * inside * (1.0 - line);
    float lineAlpha = vLine.a * line;
    float alpha = fillAlpha + lineAlpha;
    fragColor = vec4((fill.rgb * fillAlpha + vLine.rgb * lineAlpha) / max(alpha, 0.0001), alpha);
  }
  if (fragColor.a == 0.0) discard;
}
`;

const CORNERS = 4;

export class NodeLayer extends Layer<Required<NodeLayerProps>> {
  static override layerName = 'NodeLayer';
  static override defaultProps = defaultProps;
  declare state: { model?: Model };

  override getShaders() {
    return super.getShaders({ vs, fs, modules: [project32, nodeUniforms] });
  }

  override initializeState(): void {
    this.getAttributeManager()!.addInstanced({
      instancePositions: { size: 2, accessor: 'getPosition' },
      instanceSizes: { size: 2, accessor: 'getSize' },
      instanceOutlines: { size: 1, accessor: 'getOutline' },
      instanceFillColors: { size: 4, type: 'unorm8', accessor: 'getFillColor' },
      instanceLineColors: { size: 4, type: 'unorm8', accessor: 'getLineColor' },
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
      vertexCount: CORNERS,
      isInstanced: true,
    });
    this.getAttributeManager()!.invalidateAll();
  }

  override draw(): void {
    const { lineWidth: width, minLineWidth, gap, minRadius, dotRadius } = this.props;
    const { scale } = this.context.viewport;
    const model = this.state.model!;
    model.shaderInputs.setProps({ node: { scale, lineWidth: lineWidth(width * scale, minLineWidth), gap, minRadius, dotRadius } });
    model.draw(this.context.renderPass);
  }
}
