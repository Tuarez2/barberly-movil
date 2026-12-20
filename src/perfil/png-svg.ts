// Exporta un <Svg> de react-native-svg a PNG en base64 (sin el prefijo data:). Se separa para que
// las pruebas lo sustituyan: el render nativo solo existe en el teléfono.
import type Svg from 'react-native-svg';

const LADO_PNG = 1024;

// `proporcion` es alto / ancho de la imagen.
export function pngDeSvg(svg: Svg, proporcion: number): Promise<string> {
  return new Promise((resolver, rechazar) => {
    try {
      svg.toDataURL((base64) => (base64 ? resolver(base64) : rechazar(new Error('PNG vacío'))), {
        width: LADO_PNG,
        height: Math.round(LADO_PNG * proporcion),
      });
    } catch (error) {
      rechazar(error);
    }
  });
}
