import {
  AlertCircle,
  ArrowRight,
  AudioLines,
  Check,
  CircleHelp,
  ExternalLink,
  MessagesSquare,
  Mic2,
  Radio,
  RefreshCw,
  Volume2,
} from 'lucide-react'
import type { AudioInputDevice, AudioOutputDevice } from '../audio/types'
import { findWindowsMicTuneEndpoints, getWindowsMicTuneRouteState, isMicTuneVirtualInputDevice, isMicTuneVirtualOutputDevice } from '../audio/device-routing.mjs'
import Dropdown, { type DropdownOption } from './Dropdown'

export interface LinuxDiscordRouteState {
  phase: 'idle' | 'creating' | 'ready' | 'error'
  sinkName: string | null
  error: string | null
}

interface DiscordSetupGuideProps {
  platform?: string
  inputDevices: AudioInputDevice[]
  outputDevices: AudioOutputDevice[]
  selectedInputDeviceId: string
  selectedOutputDeviceId: string
  selectedMonitorDeviceId: string
  connected: boolean
  connecting: boolean
  monitoring: boolean
  activeDeviceName: string
  linuxRoute: LinuxDiscordRouteState
  onSelectInputDevice: (deviceId: string) => void
  onSelectOutputDevice: (deviceId: string) => void
  onSelectMonitorDevice: (deviceId: string) => void
  onConnectMicrophone: () => void
  onMonitoringChange: (enabled: boolean) => void
  onRefreshDevices: () => void
  onOpenWindowsSoundSettings: () => void
  onOpenBlackHoleWebsite: () => void
  onPrepareLinuxRoute: () => void
}

function compactDeviceName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '')
}

export default function DiscordSetupGuide({
  platform,
  inputDevices,
  outputDevices,
  selectedInputDeviceId,
  selectedOutputDeviceId,
  selectedMonitorDeviceId,
  connected,
  connecting,
  monitoring,
  activeDeviceName,
  linuxRoute,
  onSelectInputDevice,
  onSelectOutputDevice,
  onSelectMonitorDevice,
  onConnectMicrophone,
  onMonitoringChange,
  onRefreshDevices,
  onOpenWindowsSoundSettings,
  onOpenBlackHoleWebsite,
  onPrepareLinuxRoute,
}: DiscordSetupGuideProps) {
  const isWindows = platform === 'win32'
  const isLinux = platform === 'linux'
  const isMac = platform === 'darwin'
  const windowsMicTuneEndpoints = findWindowsMicTuneEndpoints(inputDevices, outputDevices)
  const selectedOutputLabel = outputDevices.find((device) => device.deviceId === selectedOutputDeviceId)?.label ?? ''
  const windowsRouteState = getWindowsMicTuneRouteState(inputDevices, outputDevices, selectedOutputDeviceId)
  const windowsHasDriver = isWindows && windowsRouteState !== 'driver-missing'
  const windowsMicTuneOutputIsSelected = isWindows && windowsRouteState === 'ready'
  const linuxDiscordInput = inputDevices.find((device) => compactDeviceName(device.label).includes('mictunediscord'))
  const linuxRouteIsSelected = compactDeviceName(selectedOutputLabel).includes('mictunediscord')
  const linuxHasDriverlessRoute = isLinux && linuxRoute.phase === 'ready' && linuxRouteIsSelected
  const macLoopbackIsSelected = isMac && /blackhole|loopback|multi.?output/i.test(selectedOutputLabel)
  const macLoopbackInputLabel = /blackhole|multi.?output/i.test(selectedOutputLabel) ? 'BlackHole 2ch' : 'Loopback-вход аудиоинтерфейса'
  const routeAvailable = windowsMicTuneOutputIsSelected || linuxHasDriverlessRoute || macLoopbackIsSelected
  const windowsRouteLabel = windowsMicTuneOutputIsSelected ? 'MicTune Virtual Output' : 'MicTune Driver'
  const inputOptions: DropdownOption[] = [
    { value: '', label: 'Системный микрофон', description: 'Микрофон, выбранный в Windows/macOS/Linux' },
    ...inputDevices
      .filter((device) => device.deviceId
        && !isMicTuneVirtualInputDevice(device.label)
        && !compactDeviceName(device.label).includes('mictunediscord'))
      .map((device) => ({ value: device.deviceId, label: device.label, description: 'Ваш настоящий микрофон' })),
  ]
  const outputOptions: DropdownOption[] = [
    { value: '', label: 'Системный выход', description: 'Обычные наушники или динамики' },
    ...outputDevices.map((device) => ({
      value: device.deviceId,
      label: device.label,
      description: isMicTuneVirtualOutputDevice(device.label)
        ? 'Виртуальный выход MicTune для целевого приложения'
        : 'Куда MicTune отправляет обработанный сигнал',
    })),
  ]
  const monitorOptions: DropdownOption[] = [
    { value: '', label: 'Системный выход', description: 'Наушники, выбранные в системе' },
    ...outputDevices
      .filter((device) => !isMicTuneVirtualOutputDevice(device.label) || device.deviceId === selectedMonitorDeviceId)
      .map((device) => {
        const isAppRoute = isMicTuneVirtualOutputDevice(device.label)
        return {
          value: device.deviceId,
          label: device.label,
          description: isAppRoute ? 'Маршрут MicTune для приложения, не для мониторинга' : 'Отдельное устройство для наушников',
          disabled: isAppRoute,
        }
      }),
  ]
  const monitorSharesOutputRoute = selectedMonitorDeviceId === selectedOutputDeviceId

  const badge = isWindows
    ? windowsMicTuneOutputIsSelected
      ? { label: 'MicTune Virtual Audio готов', kind: 'ready' }
      : windowsHasDriver
        ? { label: 'Выберите выход MicTune', kind: 'attention' }
        : connected
          ? { label: 'Драйвер MicTune пока недоступен', kind: 'attention' }
          : { label: 'Проверим устройства', kind: 'neutral' }
    : isLinux
      ? linuxHasDriverlessRoute
        ? { label: 'Маршрут готов', kind: 'ready' }
        : linuxRoute.phase === 'error'
          ? { label: 'Не удалось подготовить звук', kind: 'attention' }
          : { label: 'Настроим средствами Linux', kind: 'neutral' }
      : isMac
        ? macLoopbackIsSelected
          ? { label: 'Loopback выбран', kind: 'ready' }
          : { label: 'Нужен loopback-вход', kind: 'attention' }
        : { label: 'Откройте настольную версию', kind: 'neutral' }

  const discordInputLabel = windowsMicTuneEndpoints.targetAppInput?.label
    ?? linuxDiscordInput?.label
    ?? (linuxRoute.sinkName
      ? `Monitor of ${linuxRoute.sinkName}`
      : isLinux ? 'Monitor of MicTune-Discord' : 'MicTune Virtual Microphone')

  return (
    <section className="panel discord-guide-panel" aria-labelledby="discord-guide-title">
      <div className="discord-guide-head">
        <div className="discord-guide-copy">
          <span className="discord-guide-eyebrow"><AudioLines size={15} /> Виртуальный аудиовыход</span>
          <h2 id="discord-guide-title">Обработанный голос в приложениях</h2>
          <p>Направьте обработанный голос MicTune в Discord, OBS, игру, видеозвонок или другое приложение. В Windows системный виртуальный драйвер MicTune пока отложен и не поставляется в версии 1.7.1; на Linux маршрут можно создать через PulseAudio/PipeWire-Pulse.</p>
        </div>
        <span className={`discord-route-badge is-${badge.kind}`}>
          {badge.kind === 'ready' ? <Check size={14} /> : badge.kind === 'attention' ? <AlertCircle size={14} /> : <CircleHelp size={14} />}
          {badge.label}
        </span>
      </div>

      <div className={`discord-signal-route ${routeAvailable ? 'is-ready' : ''}`} aria-label="Путь аудиосигнала от микрофона через MicTune в другое приложение">
        <div className="discord-route-node">
          <span className="discord-route-icon"><Mic2 size={16} /></span>
          <span>Ваш микрофон</span>
        </div>
        <span className="discord-route-link"><i /><ArrowRight size={14} /></span>
        <div className="discord-route-node is-mictune">
          <span className="discord-route-icon"><AudioLines size={16} /></span>
          <span>MicTune</span>
        </div>
        <span className="discord-route-link"><i /><ArrowRight size={14} /></span>
        <div className={`discord-route-node ${routeAvailable ? 'is-ready-node' : 'is-bridge'}`}>
          <span className="discord-route-icon">{isWindows ? <Volume2 size={16} /> : <Radio size={16} />}</span>
          <span>{isWindows ? windowsRouteLabel : isLinux ? 'Звуковой маршрут' : isMac ? 'Audio loopback' : 'Аудиомаршрут'}</span>
        </div>
        <span className="discord-route-link"><i /><ArrowRight size={14} /></span>
        <div className="discord-route-node">
          <span className="discord-route-icon"><MessagesSquare size={16} /></span>
          <span>Приложение</span>
        </div>
      </div>

      <div className="discord-steps-grid">
        <article className={`discord-step-card ${connected ? 'is-complete' : ''}`}>
          <div className="discord-step-heading">
            <span className="discord-step-number">{connected ? <Check size={14} /> : '01'}</span>
            <div><h3>Подключите микрофон</h3><p>Тот, в который вы говорите</p></div>
          </div>
          <label className="discord-guide-label" htmlFor="discord-guide-input">Выберите вход</label>
          <Dropdown
            id="discord-guide-input"
            className="settings-device-select discord-guide-select"
            value={selectedInputDeviceId}
            ariaLabel="Микрофон для MicTune"
            onChange={onSelectInputDevice}
            options={inputOptions}
          />
          <button
            type="button"
            className={`button ${connected ? 'button-secondary' : 'button-primary'} discord-guide-action`}
            onClick={onConnectMicrophone}
            disabled={connected || connecting}
          >
            {connected ? <Check size={14} /> : <Mic2 size={14} />}
            {connecting ? 'Подключаем…' : connected ? `Подключён: ${activeDeviceName || 'микрофон'}` : 'Подключить микрофон'}
          </button>
          {!connected && <small className="discord-step-hint">Если система спросит, разрешите MicTune доступ к микрофону.</small>}
          {connected && <small className="discord-step-hint is-good">Говорите — индикатор уровня должен двигаться.</small>}
        </article>

        <article className={`discord-step-card ${routeAvailable ? 'is-complete' : ''}`}>
          <div className="discord-step-heading">
            <span className="discord-step-number">{routeAvailable ? <Check size={14} /> : '02'}</span>
            <div><h3>Настройте виртуальный выход</h3><p>{isWindows ? 'MicTune Virtual Output — выход приложения' : isLinux ? 'Создаём маршрут средствами системы' : 'Куда отправить голос MicTune'}</p></div>
          </div>

          <label className="discord-guide-label" htmlFor="discord-guide-output">Выход MicTune</label>
          <Dropdown
            id="discord-guide-output"
            className="settings-device-select discord-guide-select"
            value={selectedOutputDeviceId}
            ariaLabel="Куда MicTune отправляет обработанный голос"
            onChange={onSelectOutputDevice}
            options={outputOptions}
          />

          {isWindows && windowsHasDriver ? (
            <div className={`discord-route-status ${windowsMicTuneOutputIsSelected ? 'is-ready-status' : ''}`} role="status">
              {windowsMicTuneOutputIsSelected ? <Check size={14} /> : <Volume2 size={14} />}
              <span>
                <strong>{windowsMicTuneOutputIsSelected ? 'Виртуальный выход MicTune готов' : 'Выберите MicTune Virtual Output'}</strong>
                <small>При включённом выводе MicTune отправит сигнал в {windowsMicTuneEndpoints.micTuneOutput?.label}. В целевом приложении выберите {windowsMicTuneEndpoints.targetAppInput?.label} как микрофон.</small>
              </span>
              {!windowsMicTuneOutputIsSelected && <button type="button" className="discord-route-select-link" onClick={() => onSelectOutputDevice(windowsMicTuneEndpoints.micTuneOutput!.deviceId)}>Направить звук</button>}
            </div>
          ) : isWindows ? (
            <div className="discord-route-status is-warning-status" role="status">
              {connected ? <AlertCircle size={14} /> : <CircleHelp size={14} />}
              <span><strong>{connected ? 'Драйвер MicTune не найден' : 'Подключите микрофон, чтобы проверить устройства'}</strong><small>{connected
                ? 'В этой версии подписанный виртуальный драйвер MicTune ещё не поставляется. Сторонний драйвер не нужен и не устанавливается; доступность маршрута появится после выпуска собственного драйвера.'
                : 'После подключения MicTune проверит, установлены ли виртуальные вход и выход собственного драйвера.'}</small></span>
            </div>
          ) : null}

          {isLinux && (
            <>
              <button
                type="button"
                className={`button ${linuxRoute.phase === 'ready' ? 'button-secondary' : 'button-primary'} discord-guide-action`}
                onClick={onPrepareLinuxRoute}
                disabled={!connected || linuxRoute.phase === 'creating'}
              >
                {linuxRoute.phase === 'creating' ? <RefreshCw size={14} className="is-spinning" /> : linuxHasDriverlessRoute ? <Check size={14} /> : <AudioLines size={14} />}
                {linuxRoute.phase === 'creating'
                  ? 'Настраиваем…'
                  : linuxHasDriverlessRoute
                    ? 'Маршрут готов'
                    : linuxRoute.phase === 'ready'
                      ? 'Снова выбрать маршрут'
                      : 'Настроить без драйвера'}
              </button>
              {linuxRoute.phase === 'error' && <small className="discord-step-hint is-error">{linuxRoute.error}</small>}
              {linuxHasDriverlessRoute && <small className="discord-step-hint is-good">Выход MicTune переключён на {linuxRoute.sinkName ?? 'виртуальный маршрут'}.</small>}
              {linuxRoute.phase === 'ready' && !linuxRouteIsSelected && <small className="discord-step-hint is-warning">Выберите MicTune-Discord в списке выхода или нажмите кнопку выше.</small>}
              {linuxRoute.phase === 'idle' && <small className="discord-step-hint">{connected ? 'Работает через PulseAudio/PipeWire, без установки отдельного драйвера.' : 'Сначала выберите микрофон и нажмите «Подключить микрофон».'}</small>}
            </>
          )}

          {isMac && <small className="discord-step-hint is-warning">В macOS нет встроенного loopback-входа. Выберите здесь BlackHole или выход аудиоинтерфейса с Loopback.</small>}
        </article>

        <article className={`discord-step-card ${routeAvailable ? 'is-complete' : ''}`}>
          <div className="discord-step-heading">
            <span className="discord-step-number">03</span>
            <div><h3>Выберите вход в приложении</h3><p>Discord, OBS, игра или звонок</p></div>
          </div>
          <div className="discord-monitor-control">
            <label className="discord-guide-label" htmlFor="discord-monitor-output">Устройство для прослушивания</label>
            <Dropdown
              id="discord-monitor-output"
              className="settings-device-select discord-guide-select"
              value={selectedMonitorDeviceId}
              ariaLabel="Выбрать устройство для мониторинга в наушниках"
              onChange={onSelectMonitorDevice}
              options={monitorOptions}
            />
            <button
              type="button"
              className={`button ${monitoring ? 'button-secondary' : 'button-primary'} discord-guide-action`}
              onClick={() => onMonitoringChange(!monitoring)}
              disabled={!connected}
              aria-pressed={monitoring}
            >
              {monitoring ? <Check size={15} /> : <Volume2 size={15} />}
              {monitoring ? 'Вывод и прослушивание включены' : 'Включить вывод и прослушивание'}
            </button>
            <small>{monitoring
              ? monitorSharesOutputRoute
                ? 'Обработанный сигнал идёт по выбранному маршруту; совпадающий монитор не дублируется.'
                : 'Один обработанный сигнал одновременно идёт по маршруту для приложения и в выбранные наушники.'
              : 'Вывод выключен. Включите его, чтобы отправить общий обработанный сигнал в приложение и наушники.'}
            </small>
          </div>
          {isWindows && windowsMicTuneOutputIsSelected ? (
            <ol className="discord-simple-steps">
              <li>Убедитесь, что выход MicTune выбран как <strong>{windowsMicTuneEndpoints.micTuneOutput?.label}</strong>.</li>
              <li>В Discord, OBS или другой программе выберите <strong>{discordInputLabel}</strong> как микрофон/вход.</li>
              <li>При включённом выводе голос и звуки сцены «Окоп» передаются вместе по выбранному маршруту.</li>
            </ol>
          ) : isWindows && windowsHasDriver ? (
            <ol className="discord-simple-steps">
              <li>В списке выше выберите <strong>{windowsMicTuneEndpoints.micTuneOutput?.label}</strong> как выход MicTune.</li>
              <li>В Discord, OBS или другой программе выберите <strong>{discordInputLabel}</strong> как микрофон/вход.</li>
              <li>Подключите микрофон в MicTune и проверьте индикатор входа в целевой программе.</li>
            </ol>
          ) : isWindows ? (
            <div className="discord-route-status is-warning-status">
              <AlertCircle size={14} />
              <span><strong>Виртуальный микрофон MicTune пока не доступен в этой версии</strong><small>Собственный подписанный драйвер для Windows ещё не включён в установщик 1.7.1. Не устанавливайте VB-CABLE, Stereo Mix или другой сторонний драйвер; для выпуска драйвера MicTune понадобятся подпись, явное согласие и права администратора.</small></span>
            </div>
          ) : isLinux ? (
            <ol className="discord-simple-steps">
              <li>В Discord откройте <strong>Настройки → Голос и видео</strong>.</li>
              <li>Выберите <strong>{discordInputLabel}</strong> как устройство ввода.</li>
              <li>Для вывода Discord выберите обычные наушники.</li>
            </ol>
          ) : isMac && macLoopbackIsSelected ? (
            <ol className="discord-simple-steps">
              <li>В Discord откройте <strong>Настройки → Голос и видео</strong>.</li>
              <li>Выберите <strong>{macLoopbackInputLabel}</strong> как устройство ввода, а наушники — как вывод.</li>
              <li>Проверьте микрофон и скажите пару слов.</li>
            </ol>
          ) : isMac ? (
            <div className="discord-route-status is-warning-status">
              <AlertCircle size={14} />
              <span><strong>Пока нет системного Loopback-входа</strong><small>Discord не сможет получить обработанный голос без виртуального аудиоустройства или аудиоинтерфейса с Loopback.</small></span>
            </div>
          ) : (
            <p className="discord-step-hint">Эта инструкция работает в установленной версии MicTune.</p>
          )}
          {isMac && !macLoopbackIsSelected && (
            <details className="discord-os-details">
              <summary>Подключить BlackHole 2ch</summary>
              <ol className="discord-simple-steps">
                <li>Установите BlackHole 2ch и перезапустите MicTune. Разрешите доступ к микрофону, если macOS спросит.</li>
                <li>Подключите физический микрофон и выберите <strong>BlackHole 2ch</strong> в поле «Выход MicTune» выше.</li>
                <li>Выберите BlackHole 2ch как вход Discord, а наушники — как выход Discord. В MicTune укажите наушники в поле мониторинга и включите «Вывод и прослушивание».</li>
              </ol>
              <button type="button" className="button button-secondary discord-guide-action" onClick={onOpenBlackHoleWebsite}>
                <ExternalLink size={14} /> Открыть сайт BlackHole
              </button>
              <small>Маршрут BlackHole и мониторный выход MicTune выбираются отдельно — Multi-Output Device создавать не нужно.</small>
            </details>
          )}
          {isWindows && (
            <button type="button" className="button button-secondary discord-guide-action" onClick={onOpenWindowsSoundSettings}>
              <ExternalLink size={14} /> Параметры звука Windows
            </button>
          )}
          {isWindows && windowsMicTuneOutputIsSelected && <small className="discord-step-hint is-good">Виртуальный выход MicTune выбран. Проверьте вход в целевой программе.</small>}
        </article>
      </div>

      <details className="discord-troubleshooting">
        <summary><CircleHelp size={15} /><span>Не получается? Откройте подсказки</span><span className="discord-troubleshooting-chevron">⌄</span></summary>
        <div className="discord-troubleshooting-body">
          <div><strong>В приложении не видно виртуального устройства</strong><span>Нажмите «Обновить устройства» в MicTune. Если вход не появился, перезапустите целевое приложение.</span></div>
          <div><strong>Индикатор MicTune не двигается</strong><span>Проверьте выбранный микрофон, разрешение операционной системы на доступ к нему и состояние подключения в MicTune.</span></div>
          <div><strong>Приложение не получает обработанный сигнал</strong><span>Проверьте подключение микрофона, выбранный выходной маршрут и правильный вход: собственного MicTune Virtual Microphone пока нет в версии 1.7.1; в Linux выберите monitor-вход MicTune-Discord.</span></div>
          <div><strong>Возникает эхо или повторный захват звука</strong><span>Используйте наушники. Не направляйте звук приложения в тот же микшер или виртуальный вход, который выбран как микрофон.</span></div>
        </div>
      </details>

      <div className="discord-guide-footer">
        <span><Check size={14} /> Обработка и звук остаются на вашем компьютере</span>
        <button type="button" className="discord-refresh-link" onClick={onRefreshDevices}><RefreshCw size={13} /> Обновить устройства</button>
      </div>
    </section>
  )
}
