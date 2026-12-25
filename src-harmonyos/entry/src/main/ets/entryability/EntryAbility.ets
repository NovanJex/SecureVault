import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';
import { BusinessError } from '@kit.BasicServicesKit';

const DOMAIN = 0x0000;
const TAG = 'SecureVaultAbility';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    hilog.info(DOMAIN, TAG, 'EntryAbility onCreate');
    AppStorage.setOrCreate('abilityContext', this.context);
    AppStorage.setOrCreate('windowInactiveTs', 0);
  }

  onDestroy(): void {
    hilog.info(DOMAIN, TAG, 'EntryAbility onDestroy');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    hilog.info(DOMAIN, TAG, 'EntryAbility onWindowStageCreate');

    try {
      windowStage.on('windowStageEvent', (eventType: window.WindowStageEventType) => {
        if (
          eventType === window.WindowStageEventType.INACTIVE ||
          eventType === window.WindowStageEventType.HIDDEN
        ) {
          AppStorage.setOrCreate('windowInactiveTs', Date.now());
        }
      });
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'windowStageEvent listener skipped: %{public}s', JSON.stringify(err));
    }

    try {
      const mainWin = windowStage.getMainWindowSync();
      mainWin.setWindowBackgroundColor('#F8FAFC');
      // 2in1 桌面默认初始尺寸，与 Tauri (1100 x 760) 保持一致
      mainWin.resize(1100, 760).catch((err: BusinessError) => {
        hilog.warn(DOMAIN, TAG, 'resize skipped: %{public}s', err.message);
      });
    } catch (err) {
      hilog.warn(DOMAIN, TAG, 'window setup warning: %{public}s', JSON.stringify(err));
    }

    windowStage.loadContent('pages/Index', (err: BusinessError) => {
      if (err.code) {
        hilog.error(DOMAIN, TAG, 'Failed to load Index: %{public}s', JSON.stringify(err));
        return;
      }
      hilog.info(DOMAIN, TAG, 'Succeeded in loading Index.');
    });
  }
}
