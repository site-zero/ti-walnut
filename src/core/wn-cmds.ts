import { AppModalProps, openAppModal } from '@site0/tijs';
import _assign from "lodash/assign";
import _omit from "lodash/omit";
import { WnCmdRunnerProps } from '../lib/view';

export type OpenCmdRunnerOptions = WnCmdRunnerProps & {
  dialog?: Omit<AppModalProps, 'events' | 'comType' | 'comConf'>;
};

export async function openCmdRunner(
  options: OpenCmdRunnerOptions
): Promise<any> {
  let comConf = _omit(options, 'dialog');
  let dialog: AppModalProps = _assign({
    icon: 'zmdi-laptop',
    title: 'Run  Command ...',
    type: 'info',
    width: '640px',
    height: '90%',
    textOk: null,
    textCancel: 'i18n:close',
    ...(options.dialog ?? {}),
    comType: 'WnCmdRunner',
    comConf,
    model: {
      event: 'success',
    },
  });
  let re = await openAppModal(dialog);

  return re;
}
