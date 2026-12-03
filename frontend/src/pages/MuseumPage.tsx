import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hintFor, useCompanion } from '../companion/CompanionContext';
import { ERAS, REQUIRED_DISCOVERIES, findExhibit } from '../game/eras';
import { useGame } from '../game/GameContext';
import { canStartPuzzle, discoveredInCurrentEra } from '../game/progress';
import type { SceneId } from '../game/types';
import { useReducedMotion } from '../lib/useReducedMotion';
import { ArcadeDialog } from '../minigames/ArcadeDialog';
import { PuzzleDialog } from '../minigames/PuzzleDialog';
import { CinematicOverlay } from '../scenes/CinematicOverlay';
import { ENDING, INTRO, type WorldCue } from '../scenes/cinematics';
import { ARCADE_ID, MACHINE_ID, visualFor } from '../scenes/eraConfig';
import { LiteRoom } from '../scenes/LiteRoom';
import { MuseumCanvas } from '../scenes/MuseumCanvas';
import { webglAvailable, type MuseumWorld, type SceneSpec } from '../scenes/MuseumWorld';
import { useCinematic } from '../scenes/useCinematic';
import { WarpOverlay } from '../scenes/WarpOverlay';
import { ExhibitList } from '../ui/ExhibitList';
import { ExhibitPanel } from '../ui/ExhibitPanel';
import { HelpDialog } from '../ui/HelpDialog';
import { Hud } from '../ui/Hud';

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
  const [webglFailed, setWebglFailed] = useState(() => !webglAvailable());
  const lite = progress.liteMode || webglFailed;
  const [displayScene, setDisplayScene] = useState<SceneId>(() => initialScene(progress.phase, era.id));
  const displaySceneRef = useRef(displayScene);
  displaySceneRef.current = displayScene;
  const [focusId, setFocusId] = useState<string | null>(null);
  const [openExhibit, setOpenExhibit] = useState<string | null>(null);
  const [showList, setShowList] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [jump, setJump] = useState<{ from: number; to: number } | null>(null);

  const discoveredHere = discoveredInCurrentEra(progress);
  const componentCount = progress.componentsEarned.length;
  const arcadeReady = canStartPuzzle(progress);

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

  const cine = useCinematic(cineLines, onCue, onCineDone);

  /* -------------------------------------------------------- world syncing */
  const handleReady = useCallback(
    (world: MuseumWorld | null) => {
      worldRef.current = world;
      if (!world) return;
      const id = displaySceneRef.current;
      if (progress.phase === 'intro') world.showIntroStage(specRef.current('home2046'));
      else world.endCinematic(specRef.current(id));
    },
    // Only on (re)creation of the world.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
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

  const blocked =
    !!cineLines || !!openExhibit || showList || showHelp || progress.phase === 'puzzle' || progress.phase === 'jumping' || progress.phase === 'finished';
  useEffect(() => {
    if (progress.phase === 'finished' || cineLines) return; // the world manages its own camera there
    worldRef.current?.setControlsEnabled(!blocked);
    if (!blocked) focusCanvas();
  }, [blocked, progress.phase, cineLines]);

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
      if (id === ARCADE_ID) {
        if (era.puzzle !== 'breakout') return;
        if (canStartPuzzle(progress)) {
          const world = worldRef.current;
          if (world) void world.focusArcade().then(() => dispatch({ type: 'START_PUZZLE' }));
          else dispatch({ type: 'START_PUZZLE' });
        } else {
          companion.say('blocked', { missing: REQUIRED_DISCOVERIES - discoveredHere });
        }
        return;
      }
      if (id === MACHINE_ID) {
        if (era.puzzle === 'breakout') companion.say('arcadeHint');
        else if (canStartPuzzle(progress)) dispatch({ type: 'START_PUZZLE' });
        else companion.say('blocked', { missing: REQUIRED_DISCOVERIES - discoveredHere });
        return;
      }
      const x = era.exhibits.find((e) => e.id === id);
      if (!x) return;
      setOpenExhibit(id);
      companion.setFocusExhibit(id);
      if (!progress.discovered.includes(id)) {
        dispatch({ type: 'DISCOVER', exhibitId: id });
        const count = discoveredHere + 1;
        if (count === REQUIRED_DISCOVERIES) companion.say('machineReady', { component: era.component.name });
        else companion.say('exhibitFound', { exhibit: x.title, count: Math.min(count, REQUIRED_DISCOVERIES), required: REQUIRED_DISCOVERIES });
      }
    },
    [progress, era, discoveredHere, dispatch, companion],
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
      if (e.key === 'l' || e.key === 'L') setShowList((s) => !s);
      else if (e.key === '?') setShowHelp(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cineLines, openExhibit, showHelp, progress.phase]);

  const restart = () => {
    dispatch({ type: 'RESET' });
    setDisplayScene('home2046');
    worldRef.current?.showIntroStage(specRef.current('home2046'));
  };

  const focusLabel =
    focusId === MACHINE_ID
      ? 'Station de réparation'
      : focusId === ARCADE_ID
        ? arcadeReady
          ? "Jouer à la borne d'arcade"
          : 'Borne hors service — explore le musée'
        : focusId
          ? `Examiner : ${findExhibit(focusId)?.title ?? ''}`
          : null;
  const exhibit = openExhibit ? findExhibit(openExhibit) : undefined;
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
          <MuseumCanvas events={worldEvents} reducedMotion={reducedMotion} onReady={handleReady} onFatal={handleFatal} />
        )}
        {!lite && !blocked && <div className={`crosshair ${focusId ? 'crosshair--active' : ''}`} aria-hidden="true" />}
        {!lite && !blocked && focusLabel && (
          <p className={`focus-prompt ${focusId === ARCADE_ID ? 'focus-prompt--arcade' : ''}`} role="status">
            <kbd>E</kbd> {focusLabel}
          </p>
        )}
      </div>

      {!cineLines && !jump && progress.phase !== 'finished' && (
        <Hud
          era={era}
          progress={progress}
          discoveredHere={discoveredHere}
          objective={hintFor(progress, era)}
          liteMode={lite}
          onList={() => setShowList(true)}
          onHelp={() => setShowHelp(true)}
          onToggleLite={() => {
            if (webglFailed && lite) return;
            dispatch({ type: 'SET_LITE', enabled: !progress.liteMode });
          }}
        />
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
          onMachine={() => handleActivate(era.puzzle === 'breakout' ? ARCADE_ID : MACHINE_ID)}
          machineLabel={era.puzzle === 'breakout' ? "Jouer à la borne d'arcade" : 'Utiliser la station de réparation'}
          onClose={() => setShowList(false)}
        />
      )}
      {showHelp && <HelpDialog onClose={() => setShowHelp(false)} />}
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
      {progress.phase === 'puzzle' &&
        (era.puzzle === 'breakout' ? (
          <ArcadeDialog
            era={era}
            onSolved={() => {
              dispatch({ type: 'PUZZLE_SOLVED' });
              companion.say('puzzleWin', { component: era.component.name });
            }}
            onFail={() => companion.say('puzzleFail')}
            onClose={() => dispatch({ type: 'CANCEL_PUZZLE' })}
          />
        ) : (
          <PuzzleDialog
            era={era}
            onSolved={() => {
              dispatch({ type: 'PUZZLE_SOLVED' });
              companion.say('puzzleWin', { component: era.component.name });
            }}
            onFail={() => companion.say('puzzleFail')}
            onClose={() => dispatch({ type: 'CANCEL_PUZZLE' })}
          />
        ))}
      {progress.phase === 'finished' && (
        <section className="end-screen" aria-labelledby="end-title">
          <p className="end-screen__kicker">Mission accomplie</p>
          <h2 id="end-title">De retour en 2046</h2>
          <p className="end-screen__quote">« Pour revenir vers le futur, il faut d'abord comprendre comment on y est arrivé. »</p>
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
