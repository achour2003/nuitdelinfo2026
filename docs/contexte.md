# Contexte — The Museum of Time

Reference material. Not auto-loaded. Pull in when a task needs story/défi detail.

- Official subject PDF: https://www.nuitdelinfo.com/materiel_communication/2026/sujets/LaNuitDeLInfo2026-Sujet-1-Musee-2026.pdf
- Défis list: https://www.nuitdelinfo.com/defis
- Team planning doc: https://docs.google.com/document/d/12I_YX1Qo62cpwL5tCzGocSAvXqI3fhzwfVrFfyVRjZY/edit

---

## 1. National subject — Story concept

In **2046**, you live in a futuristic smart home, everything connected via IoT, with a
small autonomous **AI companion robot** moving around the house. You're the first tester
of an experimental **handheld time-manipulation prototype**. A malfunction throws you —
and your companion — back to **2006**. Same physical location, totally different world.
The machine is damaged; you can't return.

**Goal:** progressively repair the prototype and get back to 2046, helped by your robot.

The environment is an **interactive museum** of each era's most significant innovations
(medicine, environment, AI, communication, energy, transport…). You explore, discover
innovations, understand their impact, and by solving **puzzles / quizzes / challenges**
you earn **components** to repair the machine. Each repair unlocks the next era.

**The player never changes location** — the *room transforms* at each time jump.

Four periods:
- **Level 1: 2006–2016**
- **Level 2: 2016–2026**
- **Level 3: 2026–2036** (imagined future, grounded in real trends)
- **Level 4: 2036–2046** (imagined future)

Experience = interactive museum + educational escape game + 40-year time-travel adventure.
**Central message:** *"To return to the future, you must first understand how you got there."*

---

## 2. The fusion map — how our 5 défis become one app

The companion robot from the story is literally two of our défis. Build once:

```
                 ┌─────────────────────────────────────┐
                 │        AI COMPANION ROBOT            │
                 │  Copilote (brain) + Mascotte (face)  │
                 └─────────────────────────────────────┘
                     guides · explains · reacts · helps
                                   │
   ┌───────────────┬──────────────┼──────────────┬────────────────┐
   │               │              │              │                │
 2006–2016      2016–2026      2026–2036      2036–2046      (each era =
 room scene     room scene     room scene     room scene      one 3D room
   │               │              │              │             transform)
   └──── puzzles / quizzes to earn repair components ──────┘
                     one puzzle type = CASSE-SITE (breakout)
                                   │
            everything logs errors → CAFÉ (observability) → /admin/logs
                                   │
                 whole repo wrapped in → TPS (CI/CD quality gate)
```

---

## 3. Chosen défis — full text (source of truth for requirements)

> The precise jury checklist (Definition of Done) is in `docs/defis.md`. This section is the narrative/background.

### Défi A — Copilote Responsable (IA · École Polytechnique de Sousse)
Integrate an AI copilot targeting a concrete user need. Real utility, accessible,
transparent about its limits; secure, sober, and **continuity of service if the AI is
unavailable**. Any tech/model allowed (hosted, open source, or local).
Expected: a copilot for a precise need presented on the home page; clear statement of
its uncertainties/limits; secure integration (**no API key in the browser**); a
**degraded mode** usable without AI; keyboard + screen-reader usable; a *"How our copilot
works"* page (model used, data sent, number of AI calls per use, known limits);
**three example queries for the jury, including one trap query.**

→ *In our app:* the companion robot explaining innovations, detecting prototype
malfunctions, and guiding repairs.

### Défi B — Faire revenir une mascotte d'antan (Ergonomie · CESI Arras)
Design an original interface mascot integrated into the app. It must understand the app
context, genuinely help the user, and leave them in control. This is about ergonomics and
interaction design — a decorative mascot or a generic chatbot is not enough. AI optional;
avoid protected characters.
Expected: (1) an original mascot with its own visual + tone tied to the app/subject;
(2) reactions to **≥3 distinct situations** (e.g. a key page, an error, a success);
(3) at least one **concrete help** (shortcut, explanation, error prevention, task
assistance); (4) controls to **mute/reduce** the mascot and set its frequency, with the
choice **remembered** (insistent mode = bonus); (5) keyboard use, understandable without
sound, respects reduced-motion preference.

→ *In our app:* the same companion robot's personality, voice, and on-screen reactions.

### Défi C — Casse-site (Fun · Capgemini)
An original adaptation of the classic breakout/brick-breaker. Bricks can represent site
elements, data, or anything the team imagines. Reuse or subvert the genre; nothing
inappropriate. Judged on originality, quality, mechanics, and fun. 5-minute presentation
to ≥2 examiners. A hosted solution integrated into the national subject is expected; the
inventiveness of the visualization and how it works with the chosen source matter. (3D is
**not** required.)

→ *In our app:* a museum puzzle mini-game — e.g. break "obsolete tech" bricks to recover a
prototype component. Diegetic, integrated into a level.

### Défi D — Un café, deux sucres, trois erreurs dans les logs (Exploitation · La Futaie)
Integrate a system that records errors, lets you find them, and helps understand their
cause. In minutes, an admin should know what happened, spot the component involved, and
have enough info to act or escalate.
Expected: record errors at **multiple levels** (code interpretation/execution, database,
SQL query, web server or API); make errors **browsable** — find the last days' errors and
see for each its **date/time, component, and a useful diagnostic message.** Tools are free
(custom UI/backend or a supervision tool).

→ *In our app:* structured logging across front + back, surfaced in an `/admin/logs` view.

### Défi E — Développez façon TPS (Qualité · Toyota TMMF)
Build your software factory, Toyota Production System style. Rewards production discipline:
green Quality Gate, tests, coverage, commit regularity, Kaizen trajectory.
Expected: public GitHub repo active the whole night; the exact Toyota workflow call file
(3 lines, unmodified); **protected `main`** (merge blocked if SonarCloud gate is red); a
team **SONAR_TOKEN** secret; the registration identity fingerprint in the call file;
**≥20 commits** over the night; tests producing a coverage report (JaCoCo / pytest-cov /
**LCOV or Vitest** — we use Vitest/LCOV).

→ *In our app:* our CI pipeline and commit discipline, not a feature.
