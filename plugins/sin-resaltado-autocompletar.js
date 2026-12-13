// Config plugin de Expo (E4B.P, T8.58): quita el resaltado verde oliva por defecto de
// Android Autofill en los campos de texto asignando android:autofilledHighlight transparente.
const { withAndroidStyles } = require('expo/config-plugins');

function conSinResaltadoAutocompletar(config) {
  return withAndroidStyles(config, (modConfig) => {
    const estilos = modConfig.modResults.resources.style ?? [];
    const temaApp = estilos.find((estilo) => estilo.$?.name === 'AppTheme');
    if (temaApp) {
      temaApp.item = temaApp.item ?? [];
      const existente = temaApp.item.find((item) => item.$?.name === 'android:autofilledHighlight');
      if (existente) {
        existente._ = '@android:color/transparent';
      } else {
        temaApp.item.push({
          $: { name: 'android:autofilledHighlight' },
          _: '@android:color/transparent',
        });
      }
    }
    return modConfig;
  });
}

module.exports = conSinResaltadoAutocompletar;
