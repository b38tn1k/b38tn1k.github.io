---
layout: post
title: "learning about local coding agents"
date: 2026-11-19
categories: [code, ai]
wide: true
published: true
permalink: /code/ai/2026/11/19/local-coding-agents/
---

> [it's] quite terrible to have everybody have a bunch of the world’s limited supply of DRAM sitting in their own computer and being used 5% of the time.
> - samma, 29/10/2026

Charlton Heston would probably have something to say about that... 

Within arm's reach of my main desk I have ~310 TFLOPs of compute. Historically these compute resources have been used for prototyping and development of specific computer vision and data analysis applications. Which means, depending on the project, sometimes I have machines sitting idle. 

My current cold take - LLMs have reduced the perceived expense related to code generation. I don't know if they have made code cheaper (how do you maintain something you don't understand?) but I have noticed clients expecting more software for the same or less value. Agentic assisted coding sorta makes this expectation reasonable. I have some issues. The biggest problem for me is working on projects with CUI/ITAR data. Projects on CUI data cannot benefit from the commercially available cloud hosted services that have become popular for other types of software development - that would require sending controlled data to uncontrolled endpoints. CUI/ITAR-focused LLM providers probably exist, but given the cost of basic CUI data handling via the internet, along with the variety of quality of cloud hosted LLM providers, this is not an avenue I am interested in exploring. 

## So, how about I use my 'idle' RAM more, reduce my heating bills, and learn how to use local llms for fun and profit?

I followed some tutorials on setting up [Pi](https://pi.dev) with [llama](https://llama-cpp.com) . I got bored - it all seems sensible, it all makes sense. I handed the setup over Codex (I shouldn't have). I have 3 compute assets hosting/serving LLMs to 4 compute consoles running Pi. I wanted a set of 'small dumb and fast' models, along with some 'larger, slow and smart' models - my mindset here was informed by the "Thinking" level you can choose in most commercial provider's interfaces, but I guess abstracted a little. Once the system was built out, I was satisfied that the smaller agents could do the things I wanted - single-function level operations, advanced searching, etc. The larger agents were harder to understand - if I wanted to bring in one of my standard project kick-off templates (like Flask + openCV wrapped up in electron with custom UI assets), weird stuff could happen. I needed to calibrate how much I should trust the local 35B-param type models - what can they do on their own, what is their limit? 

I have a hard time understanding a lot of the benchmarks provided by LLM developers. My favorite benchmark comes from hackernews - [what does an AI model draw when asked for an SVG of a pelican riding a bicycle?](https://pelicanbenchmark.com). It is funny, the problem is easy to understand, and the results are immediate and obvious to comprehend. Given that I wanted to understand how much I can trust my local models, I wanted something a little more complex but with the same ease of understanding. I figured small/simple YOLO-style web app builds might be a nice approach - build a Snake game clone with some configuration, test it, iterate. 

## Vibes, YOLO Local, YOLOcal

I worked with Codex to design an experiment in which different arrangements and approaches to agentic coding were employed. I did not do any research into the approaches - I started with ones I knew. I asked Codex to research others. I figured that once the results land I could dig in and understand the configuration that gave me the good results. This was a background project that I really just wanted to kick off and think about for maybe 1 hour a day. 

Early on I was concerned with context window - that was something visible to me, a basic user, as a bottleneck and frustration - context compression being a moment where information can be scrambled or lost and projects can go haywire. It took about 5 experiments to realise my two chosen test case llms (one being a remix of the other) were not really CUI compatible for other boring/stupid reasons - i decided to continue anyway for the learning. I got 13 experiments in before I realised that llama allows configuration of models that extends beyond the standard commercial providers - stuff like temperature, Top-k, Top-p, Min-p, etc etc.. and the model publishers provide application-specific guidance for these values, which in my hand off of the Pi/llama setup to Codex had been ignored. Lesson learned. 

Even with this failure mode making itself visible, as more and more applications were being shipped, I handed off a lot of the evaluation/analysis to Codex - i just wanted to find the good ones and Codex is a 'good enough' pre-human-eyes filter. There is a scene in season 5 of the tv show Silicon Valley in which the character Big Head meets a 'super intelligent' humanoid robot (Fiona) and attempts to understand it by asking a maths question, which he then validates by asking Siri. This whole project felt a little bit like this - using a llm to validate the performance of other llms is not ideal, but good enough to teach me some stuff, and to get up and running. 

Codex made a pretty nice scoreboard tool that consolidated all the experiments - Codex's analysis and all the shipped apps are provided below. This experiment had very little rigor, poorly chosen candidate models for my problem statement, and followed a convoluted path with some silly detours and failures. The results are less-than-compelling in terms of a models capabilities (i guess, maybe not - what would the goal state be anyway?). I think the results are informative in relation to understanding how I can/should use these models. I have since learnt more about model ablation, and I do want to repeat this experiment on some of my new custom models, but for now I feel like I have found an ok-enough pause point. 

### One additional insight
Getting commercial agents to supervise and coordinate local agents to build code generally appears to burn more tokens (for the commerical model) than it would to just get the commercial model to build the thing. 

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

{% include llm_experiment_1/ant-farm-style.html %}

<div class="lab-report" markdown="1">

<hr>

## Experiment
{: #experiment}

### The premise

Could a short prompt get a local agent to deliver a working offline app? We tested Ornith and Qwen on five briefs across 14 setups: 140 comparison attempts plus five setup calibrations. We started with solo builds, added planning and review loops, tried guided repairs, then checked the authors’ recommended settings and repeated solo and supervised runs. Each brief asked for one self-contained HTML file.

<section id="briefs"><h3>The five briefs</h3><p>Exact briefs; generic harness instructions vary.</p><details><summary>Reaction timer</summary><blockquote>Build a polished reaction-time tester with a random wait, false-start detection, five trials, and a results summary. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.</blockquote></details><details><summary>Snake</summary><blockquote>Build a playable Snake game with keyboard controls, food, scoring, wall and self collisions, pause, restart, and increasing difficulty. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.</blockquote></details><details><summary>Pixel painter</summary><blockquote>Build a pixel-art painting tool with an editable canvas size, color palette, brush, eraser, undo/redo, clear, and PNG export. Support mouse and touch. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.</blockquote></details><details><summary>Breakout with level editor</summary><blockquote>Build Breakout with a level editor: draw and erase bricks, play your layout, show score and lives, restart, and save/load the level as JSON. Support keyboard and mouse or touch. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.</blockquote></details><details><summary>Simple drawer tray generator</summary><blockquote>Build a maker tool for a rectangular drawer-organizer tray. Let me edit outer dimensions, row/column counts, wall thickness, and floor thickness. Show clear compartment dimensions, a rotatable 3D preview, and export a printable STL. Start at 180 x 120 x 30 mm with a 3 x 2 grid. Deliver a single self-contained offline index.html. Work only in this directory, finish autonomously, and verify it works.</blockquote></details></section>

{% include llm_experiment_1/ant-farm-configurations.html %}

<div id="methods" markdown="1">

### Methods and limits

Pi wrote every app and repair. Codex configured the harness and independently tested the outputs. Solo/loop rounds generally had 60 minutes; human rescue had 60 minutes; local paired rescue had 120 minutes and at most three worker prompts. Repairs began from frozen existing apps, with creation and repair costs kept separate.

Scores total 100: functionality 40, artifact correctness 25, usability 15, verification 10 and autonomy 10. The small result badge requires at least 90 on normalized app quality and no known required blocker; the overall grade also measures process. Human-directed repairs earn no autonomy points.

Checks used actual source, event handlers, Canvas pixels and downloaded bytes. Browser layout, GPU rendering and physical printability remain unverified. There is one valid trial per cell, with equal task weighting and different difficulty across tasks.

[Full protocol](/llm_experiment_1/strategies/README.md).


</div>

### Caveats

Settings, tooling and time budgets changed together. Qwen’s proof timer and painter read prior material; both remain flagged and included. Five setup calibrations are outside comparison means. A review-only detour and the power-interrupted Snake retain their logs and costs; the replacement Snake starts from its original seed. Loading billion-context did not prove that compression occurred.


<hr>

## Results
{: #results}

{% include llm_experiment_1/ant-farm-matrix.html %}

{% include llm_experiment_1/ant-farm-comparison.html %}

### Tokens & runtime

Recorded model usage across app attempts, calibrations, interviews and the stopped review-only detour.

<div class="table-wrap usage-table" markdown="1" id="usage">

| Model | Fresh input | Generated | Cached context | Accounted total | Run hours |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ornith | 7.18M | 4.41M | 350.17M | 361.77M | 41.19 |
| Qwen | 12.06M | 3.45M | 290.24M | 305.75M | 28.95 |
| Recorded compactions | 1.49M | 0.26M | 0.02M | 1.76M | included above |
| Model interviews | 0.02M | 0.01M | 0.00M | 0.03M | 0.06 |
| Review-only detour | 1.54M | 0.49M | 32.87M | 34.90M | 3.54 |
| **Total** | **22.30M** | **8.62M** | **673.30M** | **704.22M** | **73.74** |

</div>

M = million tokens. Cached context is counted again on each request. Hours are cumulative recorded run time, with overlap between actors; they are not GPU-hours. Codex work, setup probes and unknown usage from failed or aborted responses are excluded. Recorded compactions are counted once.

{% include llm_experiment_1/ant-farm-interviews.html %}

Full transcripts are downloadable gzip files; decompress them to read the original JSONL.

[All comparison data](/llm_experiment_1/public-report.json).

{% include llm_experiment_1/ant-farm-builds.html %}

<hr>

## Findings
{: #field-notes}

### No clean sweep

No autonomous configuration delivered five A-range apps. Games often worked along their normal path, then failed on restart, resize or an edge case. Trays repeatedly exported incorrect or nonmanifold geometry.

### Read the manual first

RTFM solo produced the highest fresh-build means: Ornith <span class="score-chip mid">78.2/100</span>, Qwen <span class="score-chip mid">73/100</span>. We reached that round late: earlier runs used different reasoning controls, sampling and serving behavior. The RTFM round verified the actual backend settings, author templates and tool/thinking history before launch. These bundled changes and single trials prevent attributing the gain to one setting.

### Supervision helped, but missed the finish

Repairing all five RTFM outputs lifted Ornith’s full-rubric mean to <span class="score-chip good">84/100</span> and Qwen’s to <span class="score-chip good">81.2/100</span>. Only the two timers passed the app-quality target. A-range Snake and Breakout scores still had required defects. Supervisors made useful repairs, introduced regressions, missed whole interaction paths and sometimes waited for a worker that was waiting for instructions.

Codex-directed rescue brought 7/10 apps to the product target on its own frozen seed groups. It used concrete reproductions and expected outcomes; the local models wrote every repair. Different seeds, budgets and assistance make this a separate comparison.

### Evidence mattered more than green labels

Planning, proof and fresh-session loops did not guarantee working apps. Source scans and copied-function tests missed broken controls, pixels and export bytes. The most useful checks exercised the delivered artifact through real interaction sequences. Workflow completion, overall grade and product correctness stayed separate.

The follow-up uses Qwen as implementer and Ornith as reviewer, with a staged specification, actionable independent failures and an active watcher. The benchmark supports that practical starting point; it does not establish a universally best team.


{% include llm_experiment_1/ant-farm-controls.html %}

</div>
