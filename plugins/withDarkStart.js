const { AndroidConfig, withAndroidColors } = require('expo/config-plugins');

/** Without this, a white screen flashes before the black app opens. */
module.exports = (config) =>
  withAndroidColors(config, (colors) => {
    colors.modResults = AndroidConfig.Colors.assignColorValue(colors.modResults, {
      name: 'splashscreen_background',
      value: config.backgroundColor,
    });
    return colors;
  });
