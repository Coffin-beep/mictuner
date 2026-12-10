import { useMemo } from 'react'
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
import { findWindowsVirtualCable, isVirtualCableCaptureDevice, isVirtualCablePlaybackDevice, isWindowsStereoMixInput } from '../audio/device-routing.mjs'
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
  connected: boolean
  connecting: boolean
  monitoring: boolean
  activeDeviceName: string
  linuxRoute: LinuxDiscordRouteState
  onSelectInputDevice: (deviceId: string) => void
  onSelectOutputDevice: (deviceId: string) => void
  onConnectMicrophone: () => void
  onMonitoringChange: (enabled: boolean) => void
  onRefreshDevices: () => void
  onOpenWindowsSoundSettings: () => void
  onOpenWindowsVirtualCableWebsite: () => void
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
  connected,
  connecting,
  monitoring,
  activeDeviceName,
  linuxRoute,
  onSelectInputDevice,
  onSelectOutputDevice,
  onConnectMicrophone,
  onMonitoringChange,
  onRefreshDevices,
  onOpenWindowsSoundSettings,
  onOpenWindowsVirtualCableWebsite,
  onOpenBlackHoleWebsite,
  onPrepareLinuxRoute,
}: DiscordSetupGuideProps) {
  const isWindows = platform === 'win32'
  const isLinux = platform === 'linux'
  const isMac = platform === 'darwin'
  const systemMixInputs = useMemo(
    () => inputDevices.filter((device) => isWindowsStereoMixInput(device.label)),
    [inputDevices],
  )
  const windowsCable = useMemo(() => findWindowsVirtualCable(inputDevices, outputDevices), [inputDevices, outputDevices])
  const windowsHasDriverlessRoute = isWindows && systemMixInputs.length > 0
  const windowsHasCablePair = isWindows && Boolean(windowsCable.discordInput && windowsCable.micTuneOutput)
  const selectedOutputLabel = outputDevices.find((device) => device.deviceId === selectedOutputDeviceId)?.label ?? ''
  const windowsCableIsSelected = isWindows && windowsHasCablePair && Boolean(
    windowsCable.micTuneOutput && windowsCable.micTuneOutput.deviceId === selectedOutputDeviceId,
  )
  const linuxDiscordInput = inputDevices.find((device) => compactDeviceName(device.label).includes('mictunediscord'))
  const linuxRouteIsSelected = compactDeviceName(selectedOutputLabel).includes('mictunediscord')
  const linuxHasDriverlessRoute = isLinux && linuxRoute.phase === 'ready' && linuxRouteIsSelected
  const macLoopbackIsSelected = isMac && /blackhole|loopback|multi.?output/i.test(selectedOutputLabel)
  const macLoopbackInputLabel = /blackhole|multi.?output/i.test(selectedOutputLabel) ? 'BlackHole 2ch' : 'Loopback-вход аудиоинтерфейса'
  const routeAvailable = windowsHasDriverlessRoute || windowsCableIsSelected || linuxHasDriverlessRoute || macLoopbackIsSelected
  const windowsRouteLabel = windowsCableIsSelected || windowsHasCablePair
    ? 'VB-CABLE'
    : windowsHasDriverlessRoute ? 'Stereo Mix' : 'Нужен маршрут'
  const inputOptions: DropdownOption[] = [
    { value: '', label: 'Системный микрофон', description: 'Микрофон, выбранный в Windows/macOS/Linux' },
    ...inputDevices
      .filter((device) => device.deviceId
        && !isWindowsStereoMixInput(device.label)
        && !isVirtualCableCaptureDevice(device.label)
        && !compactDeviceName(device.label).includes('mictunediscord'))
      .map((device) => ({ value: device.deviceId, label: device.label, description: 'Ваш настоящий микрофон' })),
  ]
  const outputOptions: DropdownOption[] = [
    { value: '', label: 'Системный выход', description: 'Обычные наушники или динамики' },
    ...outputDevices.map((device) => ({
      value: device.deviceId,
      label: device.label,
      description: isVirtualCablePlaybackDevice(device.label)
        ? 'VB-CABLE: приложение сможет выбрать CABLE Output как микрофон'
        : 'Куда MicTune отправляет обработанный голос',
    })),
  ]

  const badge = isWindows
    ? windowsCableIsSelected
      ? { label: 'VB-CABLE готов', kind: 'ready' }
      : windowsHasDriverlessRoute
        ? { label: 'Stereo Mix найден', kind: 'ready' }
        : windowsHasCablePair
          ? { label: 'VB-CABLE найден', kind: 'attention' }
          : connected
            ? { label: 'Нужен виртуальный маршрут', kind: 'attention' }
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

  const discordInputLabel = windowsCableIsSelected
    ? windowsCable.discordInput?.label
    : windowsHasDriverlessRoute
      ? systemMixInputs[0]?.label
      : windowsCable.discordInput?.label
        ?? linuxDiscordInput?.label
        ?? (linuxRoute.sinkName ? `Monitor of ${linuxRoute.sinkName}` : 'Monitor of MicTune-Discord')

  return (
    <section className="panel discord-guide-panel" aria-labelledby="discord-guide-title">
      <div className="discord-guide-head">
        <div className="discord-guide-copy">
          <span className="discord-guide-eyebrow"><AudioLines size={15} /> Виртуальный аудиовыход</span>
          <h2 id="discord-guide-title">Обработанный голос в приложениях</h2>
          <p>Направьте голос MicTune в Discord, OBS, игру, видеозвонок или любое другое приложение. Для отдельного виртуального выхода в Windows используйте VB-CABLE: его системный драйвер устанавливается один раз, после чего появятся вход и выход кабеля.</p>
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
            <div><h3>Настройте виртуальный выход</h3><p>{isWindows ? 'CABLE Input — выход MicTune' : isLinux ? 'Создаём маршрут средствами системы' : 'Куда отправить голос MicTune'}</p></div>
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

          {isWindows && windowsHasCablePair ? (
            <div className={`discord-route-status ${windowsCableIsSelected ? 'is-ready-status' : ''}`} role="status">
              {windowsCableIsSelected ? <Check size={14} /> : <Volume2 size={14} />}
              <span>
                <strong>{windowsCableIsSelected ? 'Виртуальный выход MicTune готов' : 'VB-CABLE найден — можно подключить'}</strong>
                <small>MicTune отправит звук в {windowsCable.micTuneOutput?.label}. В целевом приложении выберите {windowsCable.discordInput?.label} как микрофон.</small>
              </span>
              {!windowsCableIsSelected && <button type="button" className="discord-route-select-link" onClick={() => onSelectOutputDevice(windowsCable.micTuneOutput!.deviceId)}>Направить звук</button>}
            </div>
          ) : isWindows && systemMixInputs.length > 0 ? (
            <div className="discord-route-status is-ready-status" role="status">
              <Check size={14} />
              <span><strong>Найдено: {systemMixInputs.map((device) => device.label).join(', ')}</strong><small>Встроенный Stereo Mix можно выбрать как вход приложения; MicTune должен выводить на захватываемый им выход.</small></span>
            </div>
          ) : isWindows && (windowsCable.discordInput || windowsCable.micTuneOutput) ? (
            <div className="discord-route-status is-warning-status" role="status">
              <AlertCircle size={14} />
              <span><strong>VB-CABLE найден не полностью</strong><small>{windowsCable.discordInput ? `${windowsCable.discordInput.label} уже виден, но MicTune не видит CABLE Input в списке выходов.` : `${windowsCable.micTuneOutput?.label} виден, но не найден CABLE Output для целевого приложения.`} Нажмите «Обновить устройства» ниже.</small></span>
            </div>
          ) : isWindows ? (
            <div className={`discord-route-status ${connected ? 'is-warning-status' : ''}`} role="status">
              {connected ? <AlertCircle size={14} /> : <CircleHelp size={14} />}
              <span><strong>{connected ? 'Виртуальный выход пока не найден' : 'Подключите микрофон, чтобы проверить устройства'}</strong><small>{connected ? 'Windows требует системный аудиодрайвер. Установите VB-CABLE один раз, затем обновите список устройств; MicTune не устанавливает драйвер без подтверждения.' : 'Windows показывает названия аудиоустройств после разрешения доступа к микрофону.'}</small></span>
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
          {routeAvailable && (
            <div className="discord-monitor-control">
              <button
                type="button"
                className={`button ${monitoring ? 'button-secondary' : 'button-primary'} discord-guide-action`}
                onClick={() => onMonitoringChange(!monitoring)}
                disabled={!connected}
                aria-pressed={monitoring}
              >
                {monitoring ? <Check size={15} /> : <Volume2 size={15} />}
                {monitoring ? 'Вывод звука включён' : 'Включить вывод звука'}
              </button>
              <small>{monitoring
                ? 'Обработанный голос отправляется на выбранный выход MicTune.'
                : isLinux || isMac
                  ? 'Включите вывод, чтобы выбранный loopback-маршрут получил обработанный звук.'
                  : windowsCableIsSelected
                    ? 'Включите вывод MicTune: голос и фоновый звук пойдут в CABLE Output для выбранного приложения.'
                    : 'Включите вывод, чтобы Stereo Mix мог передать обработанный звук в выбранное приложение.'}
              </small>
            </div>
          )}
          {isWindows && windowsHasCablePair ? (
            <ol className="discord-simple-steps">
              <li>Убедитесь, что MicTune отправляет звук в <strong>{windowsCable.micTuneOutput?.label}</strong>.</li>
              <li>В настройках аудио нужного приложения выберите <strong>{windowsCable.discordInput?.label}</strong> как микрофон/вход.</li>
              <li>В MicTune включите «Вывод звука», а в приложении оставьте вывод на обычные наушники.</li>
            </ol>
          ) : isWindows && systemMixInputs.length > 0 ? (
            <ol className="discord-simple-steps">
              <li>В настройках аудио целевого приложения выберите <strong>{discordInputLabel}</strong> как микрофон/вход.</li>
              <li>Включите вывод MicTune и проверьте, что приложение получает обработанный сигнал.</li>
              <li>Помните: Stereo Mix может захватывать и другие звуки Windows.</li>
            </ol>
          ) : isWindows ? (
            <ol className="discord-simple-steps">
              <li>Нажмите «Установить VB-CABLE» и скачайте драйвер с сайта разработчика.</li>
              <li>Запустите установщик от имени администратора и перезагрузите Windows, если она попросит.</li>
              <li>Вернитесь в MicTune, обновите устройства и направьте звук в CABLE Input.</li>
            </ol>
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
                <li>Включите вывод звука, затем выберите BlackHole 2ch как вход Discord. Для вывода Discord выберите наушники.</li>
              </ol>
              <button type="button" className="button button-secondary discord-guide-action" onClick={onOpenBlackHoleWebsite}>
                <ExternalLink size={14} /> Открыть сайт BlackHole
              </button>
              <small>Чтобы слышать себя в наушниках одновременно, создайте Multi-Output Device в приложении Audio MIDI Setup.</small>
            </details>
          )}
          {isWindows && !windowsHasCablePair && (
            <button type="button" className="button button-secondary discord-guide-action" onClick={onOpenWindowsVirtualCableWebsite}>
              <ExternalLink size={14} /> Установить VB-CABLE (один раз)
            </button>
          )}
          {isWindows && systemMixInputs.length === 0 && !windowsHasCablePair && (
            <button type="button" className="button button-secondary discord-guide-action" onClick={onOpenWindowsSoundSettings}>
              <ExternalLink size={14} /> Параметры звука Windows
            </button>
          )}
          {isWindows && (systemMixInputs.length > 0 || windowsCableIsSelected) && <small className="discord-step-hint is-good">Включите вывод MicTune и проверьте вход в целевом приложении.</small>}
        </article>
      </div>

      {isWindows && connected && systemMixInputs.length === 0 && !windowsHasCablePair && !windowsCable.discordInput && !windowsCable.micTuneOutput && (
        <div className="discord-no-route-note">
          <AlertCircle size={15} />
          <p><strong>MicTune не создаёт системный выход без аудиодрайвера:</strong> установите VB-CABLE один раз. После этого Windows покажет CABLE Input как выход MicTune и CABLE Output как вход для Discord, OBS, игры или другого приложения. Установка драйвера выполняется только с вашего согласия.</p>
        </div>
      )}

      {windowsHasDriverlessRoute && !windowsCableIsSelected && (
        <div className="discord-echo-note">
          <Volume2 size={15} />
          <p><strong>Важно:</strong> Stereo Mix может захватывать все звуки компьютера, включая чужие голоса и системные уведомления. Для изолированного голоса MicTune лучше использовать VB-CABLE.</p>
        </div>
      )}

      <details className="discord-troubleshooting">
        <summary><CircleHelp size={15} /><span>Не получается? Откройте подсказки</span><span className="discord-troubleshooting-chevron">⌄</span></summary>
        <div className="discord-troubleshooting-body">
          <div><strong>В приложении не видно виртуального устройства</strong><span>Нажмите «Обновить устройства» в MicTune. Если вход не появился, перезапустите целевое приложение.</span></div>
          <div><strong>Индикатор MicTune не двигается</strong><span>Проверьте выбранный микрофон, разрешение операционной системы на доступ к нему и состояние подключения в MicTune.</span></div>
          <div><strong>Приложение не получает обработанный сигнал</strong><span>Включите вывод MicTune и выберите правильный вход: CABLE Output, Stereo Mix или monitor-вход MicTune-Discord.</span></div>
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
