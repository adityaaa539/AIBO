const { withAppBuildGradle } = require('expo/config-plugins');

const LOAD_KEY = `
// Set aibo.signing in your own gradle.properties to the path of signing.properties.
def aiboSigning = findProperty('aibo.signing')
if (!aiboSigning) logger.warn('AIBO: no signing key set. A release build cannot update the published app.')

android {
    signingConfigs {
        release {
            if (aiboSigning) {
                def key = new Properties()
                file(aiboSigning).withInputStream { key.load(it) }
                storeFile new File(file(aiboSigning).parentFile, key.storeFile)
                storePassword key.storePassword
                keyAlias key.keyAlias
                keyPassword key.keyPassword
            }
        }
    }
}
`;

const ANDROID_BLOCK = /^android \{/m;
const RELEASE_SIGNING = /(buildTypes \{[\s\S]*?release \{[\s\S]*?signingConfig )signingConfigs\.debug/;

function addReleaseSigning(gradle) {
  if (gradle.includes('aiboSigning')) return gradle;
  if (!ANDROID_BLOCK.test(gradle) || !RELEASE_SIGNING.test(gradle)) {
    throw new Error('withReleaseSigning: build.gradle looks different than expected.');
  }
  return gradle
    .replace(RELEASE_SIGNING, '$1aiboSigning ? signingConfigs.release : signingConfigs.debug')
    .replace(ANDROID_BLOCK, `${LOAD_KEY.trim()}\n\nandroid {`);
}

/** Signs release builds with AIBO's own key. The key and its password stay outside the project. */
module.exports = (config) =>
  withAppBuildGradle(config, (gradle) => {
    gradle.modResults.contents = addReleaseSigning(gradle.modResults.contents);
    return gradle;
  });
module.exports.addReleaseSigning = addReleaseSigning;
