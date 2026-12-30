const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = 'WORKLETS_STABLE_API_TARGET';
const PATCH_LINE =
  '\n# Ditambahkan otomatis oleh plugins/withWorkletsStableApi.js\n' +
  'target_compile_definitions(expo-modules-worklets PRIVATE "WORKLETS_STABLE_API_TARGET=\\"0.14.0\\"")\n';

module.exports = function withWorkletsStableApi(config) {
  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const workletsCmakePath = path.join(
        modConfig.modRequest.projectRoot,
        'node_modules',
        'expo-modules-core',
        'android',
        'cmake',
        'worklets.cmake'
      );

      if (fs.existsSync(workletsCmakePath)) {
        const content = fs.readFileSync(workletsCmakePath, 'utf8');
        if (!content.includes(MARKER)) {
          fs.writeFileSync(workletsCmakePath, content + PATCH_LINE, 'utf8');
          console.log(
            '[withWorkletsStableApi] Menambahkan WORKLETS_STABLE_API_TARGET="0.14.0" ke worklets.cmake'
          );
        }
      }

      return modConfig;
    },
  ]);
};
