const { withGradleProperties } = require('expo/config-plugins');

/** Expo's default of 512 MB metaspace is too small for this app's release build. */
module.exports = (config) =>
  withGradleProperties(config, (gradle) => {
    const key = 'org.gradle.jvmargs';
    const value = '-Xmx3072m -XX:MaxMetaspaceSize=1024m';
    const others = gradle.modResults.filter((p) => p.type !== 'property' || p.key !== key);
    gradle.modResults = [...others, { type: 'property', key, value }];
    return gradle;
  });
