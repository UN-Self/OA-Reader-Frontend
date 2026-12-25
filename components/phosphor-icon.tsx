import React, { useContext } from 'react';
import { IconContext, type IconProps } from 'phosphor-react-native/src/lib';

type IconComponent = React.ComponentType<IconProps>;

type IconWeights = {
  regular: IconComponent;
  bold: IconComponent;
  fill: IconComponent;
};

// 只打包业务实际用到的三种字重（regular/bold/fill），比 phosphor 自带的六字重图标组件小一半。
export function createIcon(weights: IconWeights) {
  return function Icon({ color, size, style, weight, mirrored }: IconProps) {
    const context = useContext(IconContext);
    const selected = weight ?? context.weight ?? 'regular';
    const Component = selected === 'bold' ? weights.bold : selected === 'fill' ? weights.fill : weights.regular;
    const shouldMirror = mirrored ?? context.mirrored;

    return (
      <Component
        color={color ?? context.color}
        size={size ?? context.size}
        style={[context.style, style, shouldMirror ? { transform: [{ scaleX: -1 }] } : null]}
      />
    );
  };
}
