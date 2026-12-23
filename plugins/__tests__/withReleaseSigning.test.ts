import { addReleaseSigning } from '../withReleaseSigning';

const template = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution!
            signingConfig signingConfigs.debug
            minifyEnabled true
        }
    }
}
`;

test('signs only the release build with the own key', () => {
  const result = addReleaseSigning(template);
  expect(result.match(/signingConfig signingConfigs\.debug/g)).toHaveLength(1);
  expect(result).toMatch(/release \{\s+\/\/ Caution!\s+signingConfig aiboSigning \? signingConfigs\.release : signingConfigs\.debug/);
  expect(result).toContain("findProperty('aibo.signing')");
});

test('running it twice changes nothing more', () => {
  const once = addReleaseSigning(template);
  expect(addReleaseSigning(once)).toBe(once);
});

test('fails loudly when Expo changes its template', () => {
  expect(() => addReleaseSigning('android {}')).toThrow(/build\.gradle/);
});
