import { museumSecrets, SECRET_ID } from '../game/museumSecrets';
import { Modal } from '../ui/Modal';
import { FragmentWorkshop } from '../minigames/FragmentWorkshop';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hintFor, useCompanion } from '../companion/CompanionContext';
import { ERAS, REQUIRED_DISCOVERIES, findExhibit } from '../game/eras';
import { useGame } from '../game/GameContext';
import { canStartArcade, canStartExam, discoveredInCurrentEra, hasRoomComponent } from '../game/progress';
import type { SceneId } from '../game/types';
import { audio, type Sfx } from '../lib/audio';
import { useReducedMotion } from '../lib/useReducedMotion';
import { ArcadeDialog } from '../minigames/ArcadeDialog';
import { ExamDialog } from '../minigames/ExamDialog';
import { CinematicOverlay } from '../scenes/CinematicOverlay';
import { ENDING, INTRO, type WorldCue } from '../scenes/cinematics';
import { ARCADE_ID, MACHINE_ID, visualFor } from '../scenes/eraConfig';
import { LiteRoom } from '../scenes/LiteRoom';
import { TikoDialogue } from '../companion/TikoDialogue';

import type { MuseumWorld, SceneSpec } from '../scenes/MuseumWorld';
import { useCinematic } from '../scenes/useCinematic';
import { WarpOverlay } from '../scenes/WarpOverlay';
import { CarnetDialog } from '../ui/CarnetDialog';
import { ExhibitList } from '../ui/ExhibitList';
import { ExhibitPanel } from '../ui/ExhibitPanel';
import { HelpDialog } from '../ui/HelpDialog';
import { Hud } from '../ui/Hud';
import { TUTORIAL_STEPS, Tutorial, type TutorialStep } from '../ui/Tutorial';

const MuseumCanvas = lazy(() => import('../scenes/MuseumCanvas').then(module => ({ default: module.MuseumCanvas })));

/** Sound for each cinematic beat (silent when sound is off). */
const CUE_SFX: Partial<Record<WorldCue, Sfx>> = {
  malfunction: 'glitch',
  teleport: 'teleport',
  teleportHome: 'teleport',
  arrive: 'arrive',
  charge: 'discover',
  celebrate: 'success',
};

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
}

function initialScene(phase: string, eraId: SceneId): SceneId {
  return phase === 'intro' || phase === 'ending' || phase === 'finished' ? 'home2046' : eraId;
}

export function MuseumPage() {
  const { progress, era, dispatch } = useGame();
  const companion = useCompanion();
  const reducedMotion = useReducedMotion();
  const worldRef = useRef<MuseumWorld | null>(null);
  const [worldReady,setWorldReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(() => !window.WebGLRenderingContext && !window.WebGL2RenderingContext);
  // 2.5D only as an automatic fallback when WebGL is unavailable (no manual toggle).
  const lite = webglFailed;
  const [displayScene, setDisplayScene] = useState<SceneId>(() => initialScene(progress.phase, era.id));
  const displaySceneRef = useRef(displayScene);
  displaySceneRef.current = displayScene;
  const [focusId, setFocusId] = useState<string | null>(null);
  const [openExhibit, setOpenExhibit] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [showList, setShowList] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [jump, setJump] = useState<{ from: number; to: number } | null>(null);
  const [showCarnet, setShowCarnet] = useState(false);
  const [tutoDone, setTutoDone] = useState<TutorialStep[]>([]);
  const markTuto = useCallback((step: TutorialStep) => setTutoDone((d) => (d.includes(step) ? d : [...d, step])), []);

  const discoveredHere = discoveredInCurrentEra(progress);
  const componentCount = progress.componentsEarned.length;
  const arcadeReady = canStartArcade(progress);

  const specFor = useCallback(
    (id: SceneId): SceneSpec => {
      const e = ERAS.find((x) => x.id === id);
      return {
        id,
        exhibits: e ? e.exhibits : [],
        discovered: progress.discovered,
        components: componentCount,
        withArcade: e?.puzzle === 'breakout',
        arcadeLocked: !(e && e.id === era.id && arcadeReady),
      };
    },
    [progress.discovered, componentCount, era.id, arcadeReady],
  );
  const specRef = useRef(specFor);
  specRef.current = specFor;

  /* ----------------------------------------------------------- cinematics */
  const cineLines = progress.phase === 'intro' ? INTRO : progress.phase === 'ending' ? ENDING : null;

  const onCue = useCallback((cue: WorldCue) => {
    const fx = CUE_SFX[cue];
    if (fx) audio.play(fx);
    if (cue === 'teleport' || cue === 'teleportHome') {
      const target: SceneId = cue === 'teleport' ? ERAS[0].id : 'home2046';
      setTimeout(() => setDisplayScene(target), 700);
      void worldRef.current?.cue(cue, specRef.current(target));
    } else {
      void worldRef.current?.cue(cue);
    }
  }, []);

  const focusCanvas = () => setTimeout(() => document.querySelector<HTMLCanvasElement>('.museum-canvas')?.focus(), 50);

  const onCineDone = useCallback(() => {
    if (progress.phase === 'intro') {
      setDisplayScene(era.id);
      worldRef.current?.endCinematic(specRef.current(era.id));
      dispatch({ type: 'INTRO_DONE' });
      companion.say('welcome');
      focusCanvas();
    } else if (progress.phase === 'ending') {
      setDisplayScene('home2046');
      worldRef.current?.endCinematic(specRef.current('home2046'));
      dispatch({ type: 'ENDING_DONE' });
      companion.say('ending');
    }
  }, [progress.phase, era.id, dispatch, companion]);

  const cine = useCinematic(lite || worldReady ? cineLines : null, onCue, onCineDone);

  /* -------------------------------------------------------- world syncing */
  const handleReady = useCallback(
    (world: MuseumWorld | null) => {
      worldRef.current = world;
      setWorldReady(!!world);
      if (!world) return;
      const id = displaySceneRef.current;
      if (progress.phase === 'intro') world.showIntroStage(specRef.current('home2046'));
      else world.endCinematic(specRef.current(id));
    },
    [progress.phase],
  );

  useEffect(() => {
    worldRef.current?.setDiscovered(progress.discovered);
  }, [progress.discovered]);
  useEffect(() => {
    worldRef.current?.setComponents(componentCount);
  }, [componentCount]);
  useEffect(() => {
    worldRef.current?.setArcadeLocked(!arcadeReady);
  }, [arcadeReady]);
  useEffect(() => {
    worldRef.current?.setTikoMood(companion.mood);
  }, [companion.mood]);
  useEffect(() => {
    if (companion.bubble) worldRef.current?.tikoSpeak();
  }, [companion.bubble]);

  // Dialogue: Tiko comes in front of the player while they talk.
  useEffect(() => {
    worldRef.current?.setTikoTalking(companion.conversationOpen);
  }, [companion.conversationOpen]);
  const tikoAnchor = useCallback(() => worldRef.current?.tikoScreenPoint() ?? null, []);

  const blocked =
    !!cineLines ||
    !!openExhibit ||
    showList || showSecret ||
    showHelp ||
    showCarnet ||
    companion.conversationOpen ||
    progress.phase === 'arcade' ||
    progress.phase === 'exam' ||
    progress.phase === 'jumping' ||
    progress.phase === 'finished';
  useEffect(() => {
    if (progress.phase === 'finished' || cineLines) return; // the world manages its own camera there
    worldRef.current?.setControlsEnabled(!blocked);
    if (!blocked) focusCanvas();
  }, [blocked, progress.phase, cineLines]);

  useEffect(() => {
    worldRef.current?.setOverlayOpen(!!openExhibit || showList || showSecret || showHelp || showCarnet || progress.phase === 'exam' || progress.phase === 'arcade');
  }, [openExhibit,showList,showSecret,showHelp,showCarnet,progress.phase,lite]);

  /* ---------------------------------------------------------- time jumps */
  useEffect(() => {
    if (progress.phase !== 'jumping') return;
    const next = ERAS[progress.eraIndex + 1];
    if (!next) return;
    setJump({ from: era.startYear, to: next.startYear });
    void worldRef.current?.timeJump(specRef.current(next.id));
    const swap = setTimeout(() => setDisplayScene(next.id), reducedMotion ? 800 : 2000);
    const done = setTimeout(
      () => {
        setJump(null);
        dispatch({ type: 'JUMP_DONE' });
      },
      reducedMotion ? 1800 : 3600,
    );
    return () => {
      clearTimeout(swap);
      clearTimeout(done);
    };
  }, [progress.phase, progress.eraIndex, era.startYear, reducedMotion, dispatch]);

  const prevEra = useRef(progress.eraIndex);
  useEffect(() => {
    if (prevEra.current !== progress.eraIndex) {
      prevEra.current = progress.eraIndex;
      companion.say('eraEnter', { years: era.years });
    }
  }, [progress.eraIndex, era.years, companion]);

  /* --------------------------------------------------------- interaction */
  const handleActivate = useCallback(
    (id: string) => {
      if (progress.phase !== 'explore') return;
      setShowList(false);
      if (id === SECRET_ID) {
        setShowSecret(true);
        return;
      }
      if (id === ARCADE_ID) {
        if (era.puzzle !== 'breakout') return;
        if (hasRoomComponent(progress)) companion.say('hint', { hint: `Tu as déjà gagné la ${era.component.name}. Va passer le contrôle de sortie à la station de réparation !` });
        else if (canStartArcade(progress)) {
          const world = worldRef.current;
          if (world) void world.focusArcade().then(() => dispatch({ type: 'START_ARCADE' }));
          else dispatch({ type: 'START_ARCADE' });
        } else companion.say('blocked', { missing: REQUIRED_DISCOVERIES - discoveredHere });
        return;
      }
      if (id === MACHINE_ID) {
        if (canStartExam(progress)) dispatch({ type: 'START_EXAM' });
        else if (discoveredHere < REQUIRED_DISCOVERIES) companion.say('blocked', { missing: REQUIRED_DISCOVERIES - discoveredHere });
        else companion.say('arcadeHint');
        return;
      }
      const x = era.exhibits.find((e) => e.id === id);
      if (!x) return;
      setOpenExhibit(id);
      markTuto('examine');
      companion.setFocusExhibit(id);
      if (!progress.discovered.includes(id)) {
        dispatch({ type: 'DISCOVER', exhibitId: id });
        const count = discoveredHere + 1;
        if (count === REQUIRED_DISCOVERIES)
          companion.say('machineReady', {
            next: era.puzzle === 'breakout' ? "La borne d'arcade est allumée : gagne la Bobine chronale !" : 'La station de réparation peut te faire passer le contrôle de sortie.',
          });
        else companion.say('exhibitFound', { exhibit: x.title, count: Math.min(count, REQUIRED_DISCOVERIES), required: REQUIRED_DISCOVERIES });
      }
    },
    [progress, era, discoveredHere, dispatch, companion, markTuto],
  );

  const worldEvents = useMemo(
    () => ({
      onFocus: (id: string | null) => setFocusId(id),
      onActivate: handleActivate,
      onError: () => undefined, // already logged by MuseumCanvas
    }),
    [handleActivate],
  );

  const handleFatal = useCallback(() => {
    setWebglFailed(true);
    companion.say('error', { detail: 'la 3D ne répond plus, je passe en mode 2.5D' });
  }, [companion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || cineLines || openExhibit || showHelp || progress.phase !== 'explore') return;
      const k = e.key.toLowerCase();
      if (k === 'l') setShowList((v) => !v);
      else if (k === 'c') setShowCarnet((v) => !v);
      else if (e.key === '?') setShowHelp(true);
      else if (k === 'h') markTuto('hint');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cineLines, openExhibit, showHelp, progress.phase, markTuto]);

  /* ------------------------------------------------------------ tutorial */
  const tutoActive = progress.phase === 'explore' && !progress.tutorialDone && !cineLines;
  useEffect(() => {
    if (!tutoActive) return;
    if (lite) {
      markTuto('move');
      markTuto('look');
      return;
    }
    let base: { x: number; z: number; r: number } | null = null;
    const t = setInterval(() => {
      const cam = worldRef.current?.camera;
      if (!cam) return;
      if (!base) base = { x: cam.position.x, z: cam.position.z, r: cam.rotation.y };
      if (Math.hypot(cam.position.x - base.x, cam.position.z - base.z) > 0.8) markTuto('move');
      if (Math.abs(cam.rotation.y - base.r) > 0.35) markTuto('look');
    }, 300);
    return () => clearInterval(t);
  }, [tutoActive, lite, markTuto]);
  useEffect(() => {
    if (tutoActive && companion.messages.some((m) => m.from === 'user')) markTuto('talk');
  }, [tutoActive, companion.messages, markTuto]);
  useEffect(() => {
    if (tutoActive && TUTORIAL_STEPS.every((s) => tutoDone.includes(s.id))) {
      dispatch({ type: 'TUTORIAL_DONE' });
      companion.say('hint', { hint: 'Bravo, tu maîtrises les commandes ! Examine 3 inventions pour récolter des indices de réparation.' });
    }
  }, [tutoActive, tutoDone, dispatch, companion]);

  const restart = () => {
    dispatch({ type: 'RESET' });
    setDisplayScene('home2046');
    worldRef.current?.showIntroStage(specRef.current('home2046'));
  };

  const focusLabel =
    focusId === MACHINE_ID
      ? 'Station de réparation · contrôle de sortie'
      : focusId === ARCADE_ID
        ? arcadeReady
          ? "Jouer à la borne d'arcade"
          : 'Borne hors service — explore le musée'
        : focusId
          ? focusId === SECRET_ID ? "Ouvrir l’archive" : `Examiner : ${findExhibit(focusId)?.title ?? ''}`
          : null;
  const exhibit = openExhibit ? findExhibit(openExhibit) : undefined;
  /** The invention under the crosshair, if any: what a question to Tiko is about. */
  const aimedExhibit = focusId && findExhibit(focusId) ? focusId : undefined;
  const sceneEra = ERAS.find((e) => e.id === displayScene);
  const fx = cine.line?.fx;

  return (
    <main id="main" tabIndex={-1} className="museum">
      <h1 className="sr-only">
        TEMPORA — {era.label}, {era.years}
      </h1>
      <div className="museum__stage">
        {lite ? (
          <LiteRoom
            sceneId={displayScene}
            exhibits={sceneEra?.exhibits ?? []}
            discovered={progress.discovered}
            components={componentCount}
            withArcade={sceneEra?.puzzle === 'breakout'}
            onActivate={handleActivate}
          />
        ) : (
          <Suspense fallback={<p className="loading">Ouverture de la salle…</p>}><MuseumCanvas events={worldEvents} reducedMotion={reducedMotion} onReady={handleReady} onFatal={handleFatal} /></Suspense>
        )}
        {!lite && !blocked && <div className={`crosshair ${focusId ? 'crosshair--active' : ''}`} aria-hidden="true" />}
        {!lite && !blocked && focusLabel && (
          <p className={`focus-prompt ${focusId === ARCADE_ID ? 'focus-prompt--arcade' : ''}`} role="status">
            <kbd>E</kbd> {focusLabel}
            {aimedExhibit && (
              <>
                <span className="focus-prompt__sep" aria-hidden="true" />
                <kbd>T</kbd> Demander à Tiko
              </>
            )}
          </p>
        )}
      </div>

      {!cineLines && !jump && progress.phase !== 'finished' && (
        <Hud
          era={era}
          progress={progress}
          discoveredHere={discoveredHere}
          objective={hintFor(progress, era)}
          onCarnet={() => setShowCarnet(true)}
          onList={() => setShowList(true)}
          onHelp={() => setShowHelp(true)}
          onTalk={() => companion.openConversation({ exhibitId: aimedExhibit })}
        />
      )}
      {!cineLines && !jump && progress.phase === 'explore' && !openExhibit && !showList && !showHelp && !showCarnet && !showSecret && (
        <TikoDialogue subjectId={companion.conversationOpen ? companion.focusExhibit : aimedExhibit} anchor={tikoAnchor} />
      )}

      {fx && <WarpOverlay key={`${cine.index}-${fx}`} mode={fx} reducedMotion={reducedMotion} />}
      {cineLines && <CinematicOverlay line={cine.line} index={cine.index} total={cineLines.length} onNext={cine.next} onSkip={cine.skip} />}
      {jump && <WarpOverlay mode="jump" from={jump.from} to={jump.to} reducedMotion={reducedMotion} />}

      {showList && (
        <ExhibitList
          era={era}
          discovered={progress.discovered}
          onOpen={(id) => {
            worldRef.current?.lookAt(id);
            handleActivate(id);
          }}
          onMachine={() => handleActivate(era.puzzle === 'breakout' && !hasRoomComponent(progress) ? ARCADE_ID : MACHINE_ID)}
          machineLabel={era.puzzle === 'breakout' && !hasRoomComponent(progress) ? "Jouer à la borne d'arcade" : 'Passer le contrôle de sortie'}
          onClose={() => setShowList(false)}
        />
      )}
      {showSecret && <Modal title={museumSecrets[era.id].title} kicker="Archive de Tiko" accent={museumSecrets[era.id].color} onClose={() => setShowSecret(false)}>
        <p className="secret-note">{museumSecrets[era.id].note}</p>
      </Modal>}
      {showHelp && <HelpDialog onClose={() => setShowHelp(false)} />}
      {showCarnet && <CarnetDialog progress={progress} onClose={() => setShowCarnet(false)} />}
      {tutoActive && !blocked && <Tutorial done={tutoDone} onSkip={() => dispatch({ type: 'TUTORIAL_DONE' })} />}
      {exhibit && (
        <ExhibitPanel
          exhibit={exhibit}
          accent={visualFor(era.id).accent}
          onClose={() => {
            setOpenExhibit(null);
            companion.setFocusExhibit(undefined);
          }}
        />
      )}
      {progress.phase === 'arcade' && (
        <ArcadeDialog
          era={era}
          discovered={progress.discovered}
          onSolved={() => {
            dispatch({ type: 'ARCADE_WON' });
            companion.say('puzzleWin', { component: era.component.name });
            setTimeout(() => companion.say('hint', { hint: 'Composant récupéré ! Va maintenant à la station de réparation pour le contrôle de sortie.' }), 4000);
          }}
          onFail={() => companion.say('puzzleFail')}
          onClose={() => dispatch({ type: 'CANCEL' })}
        />
      )}
      {progress.phase === 'exam' && !hasRoomComponent(progress) && (
        <FragmentWorkshop era={era} onWin={() => dispatch({type:'FRAGMENTS_ASSEMBLED'})} onClose={() => dispatch({type:'CANCEL'})} />
      )}
      {progress.phase === 'exam' && hasRoomComponent(progress) && (
        <ExamDialog
          era={era}
          discovered={progress.discovered}
          onPassed={() => {
            dispatch({ type: 'EXAM_PASSED' });
            companion.say('puzzleWin', { component: era.component.name });
          }}
          onFail={() => companion.say('puzzleFail')}
          onClose={() => dispatch({ type: 'CANCEL' })}
        />
      )}
      {progress.phase === 'finished' && (
        <section className="end-screen" aria-labelledby="end-title">
          <p className="end-screen__kicker">Mission accomplie</p>
          <h2 id="end-title">De retour en 2046</h2>
          <p className="end-screen__quote">« Quelqu’un, en 2006, avait rangé son téléphone dans une vitrine. Quarante ans plus tard, il nous a ramenés chez nous. »</p>
          <dl className="end-screen__stats">
            <div>
              <dt>Composants</dt>
              <dd>
                {componentCount}/{ERAS.length}
              </dd>
            </div>
            <div>
              <dt>Exposés</dt>
              <dd>
                {progress.discovered.length}/{ERAS.reduce((n, e) => n + e.exhibits.length, 0)}
              </dd>
            </div>
            <div>
              <dt>Années</dt>
              <dd>40</dd>
            </div>
          </dl>
          <div className="end-screen__actions">
            <button type="button" className="btn btn--primary" onClick={restart}>
              Rejouer le voyage
            </button>
            <a className="btn" href="#/copilot">
              Comment marche Tiko ?
            </a>
            <a className="btn" href="#/">
              Accueil
            </a>
          </div>
        </section>
      )}
    </main>
  );
}
