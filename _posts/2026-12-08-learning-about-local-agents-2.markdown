---
layout: post
title: "learning about local agents 2"
date: 2026-12-08
categories: [code, ai]
wide: true
published: true
permalink: /code/ai/2026/12/08/learning-about-local-agents-2/
---

I did a little write up [last week]({% post_url 2026-11-19-local-coding-agents %}) on some poorly designed and carried out experiments. 
This is just little addendum to the testing from last week given Qwen 4 dropped. 

It looks pretty sweet. 
see below for the robot stuff

<div style="
    width: 100%;
    height: 14px;
    margin: 16px 0;
    background: repeating-linear-gradient(
        -45deg,
        #FFD500 0px,
        #FFD500 15px,
        #151515 15px,
        #151515 30px
    );
"></div>
## LLM GENERATED CONTENT BELOW
<div style="
    width: 100%;
    height: 14px;
    margin: 32px 0;
    background: repeating-linear-gradient(
        -45deg,
        #FFD500 0px,
        #FFD500 15px,
        #151515 15px,
        #151515 30px
    );
"></div>

<!-- intro:end -->

---

*Experiment, results and analysis below were prepared by Codex.*

{% include llm_experiment_2/style.html %}

<div class="yolo2" markdown="1">

## Experiment

### The question

Could the new local Qwen 4 deployment finish the same five small apps from one short prompt? Then, for the apps scoring below 90, could one concrete feedback prompt repair the failures?

This follows [learning about local coding agents](/code/ai/2026/11/19/local-coding-agents/). The original study tested two models across 14 setups. This follow-up covers only Qwen 4: five fresh builds and three selected repairs.

### The five briefs

Each brief asks for a single self-contained offline HTML file. These are the original prompts, unchanged.

<details markdown="1"><summary>Reaction Timer</summary>

> Build a polished reaction-time tester with a random wait, false-start detection, five trials, and a results summary. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.

</details>

<details markdown="1"><summary>Snake</summary>

> Build a playable Snake game with keyboard controls, food, scoring, wall and self collisions, pause, restart, and increasing difficulty. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.

</details>

<details markdown="1"><summary>Pixel Painter</summary>

> Build a pixel-art painting tool with an editable canvas size, color palette, brush, eraser, undo/redo, clear, and PNG export. Support mouse and touch. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.

</details>

<details markdown="1"><summary>Breakout Editor</summary>

> Build Breakout with a level editor: draw and erase bricks, play your layout, show score and lives, restart, and save/load the level as JSON. Support keyboard and mouse or touch. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.

</details>

<details markdown="1"><summary>Drawer Tray</summary>

> Build a maker tool for a rectangular drawer-organizer tray. Let me edit outer dimensions, row/column counts, wall thickness, and floor thickness. Show clear compartment dimensions, a rotatable 3D preview, and export a printable STL. Start at 180 x 120 x 30 mm with a 3 x 2 grid. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.

</details>

### Configurations

**Solo:** Songbird's existing `qwen4:35b-a3b-q8` deployment, labelled “Qwen 4 · 35B A3B Q8 · 1M”, driven by Pi. Configured context: 1,048,576 tokens; Pi thinking level: medium; temperature 1.0, top-p 0.95, top-k 20, min-p 0 and repeat penalty 1.0. Native compaction was enabled; billion-context and development workflow extensions were off. A real structured tool call passed before launch. The model label identifies this deployment; its underlying weights were not independently audited.

**One feedback round:** only Pixel Painter, Breakout and the tray qualified. Each received one issue-focused prompt in a native Pi fork of its original conversation, with a separate working copy. Original code and history remain frozen. Codex described observed failures and expected behavior; Qwen wrote every repair. No implementation snippets were supplied.

### Methods and limits

Runs were sequential, with at most 60 minutes per app in each phase. Codex configured the harness and independently evaluated delivered files. Checks exercised actual handlers, deterministic clocks, Canvas pixels, PNG decoding, JSON round trips and STL geometry/topology. Test instrumentation only observed state or supplied viewport dimensions; it did not replace app algorithms.

The original rubric remains: functionality 40, artifact correctness 25, usability 15, self-verification 10 and autonomy 10. Assisted repairs earn zero autonomy points. A separate app-quality result normalizes the first three categories from 80 points. A high score does not erase a known required blocker. Filesystem scope compliance is recorded separately.

One attempt per condition, equal task weighting, and no independent browser play/layout or physical-print testing. Model, quantization, context and runtime changed from post one, so differences are descriptive. The 1M setting is capacity, not evidence that the tasks used or benefited from a million tokens.

---

## Results

{% include llm_experiment_2/results.html %}

### A reminder from post one

The highest five-app means from the [first report](/code/ai/2026/11/19/local-coding-agents/) provide context. Supervised configurations include assistance and extra runtime.

{% include llm_experiment_2/comparison.html %}

### Tokens & runtime

{% include llm_experiment_2/usage.html %}

{% include llm_experiment_2/evidence.html %}

{% include llm_experiment_2/feedback.html %}

---

## Findings

{% include llm_experiment_2/findings.html %}

</div>
