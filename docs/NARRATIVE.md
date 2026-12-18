# Panini-LID: Model Narrative

**By Asimov Super Intelligence**

---

## 1. Acoustic-First Language Routing

Automatic speech recognition (ASR) systems face an asymmetric cost problem: running a large multilingual decoder on every incoming audio stream wastes compute, whereas dispatching audio to the wrong monolingual decoder corrupts the transcript. **Panini-LID**, built by **Asimov Super Intelligence** and named after Pāṇini's formal generative grammar, solves this dispatch step before decoding begins. It maps raw audio across **99 spoken languages** using a **14.0 MB** Safetensors checkpoint (`weights/panini_lid.safetensors`), a **13.99 MB** Asimov Kernel archive (`weights/panini_lid.asiker`), or a **25.6 MB** ONNX graph (`weights/panini_lid.onnx`).

---

## 2. How the Architecture Works

1. **Bottleneck Convolutional Stem (`80 -> 384 -> 128 -> 384`):**
   Rather than feeding raw spectral frames straight into self-attention, Panini-LID processes 80-bin Whisper log-mel spectrograms (`3,000` frames at 100 Hz) through a two-stage temporal stem. The second stride-2 convolution projects down to a `128`-channel bottleneck before expanding back to `384`, halving the sequence length to `1,500` frames (50 Hz) while keeping parameter count and memory traffic low.

2. **Three-Layer Phonotactic Encoder (`d_model=384`, `6` heads):**
   Short phonetic cues (such as aspiration, tone contours, and consonant clusters) only disambiguate languages when viewed across multi-second context. Three pre-norm Transformer encoder blocks aggregate these patterns over the `1,500`-frame window using fixed sinusoidal positional embeddings.

3. **Energy-Masked Attentive Statistics Pooling (`768` dims):**
   Zero-padded tails on short clips carry no linguistic signal. Panini-LID derives a binary active-frame mask directly from per-frame mel-bin dynamic range (`> 0.01`, stride-2 pooled) and suppresses padded frames (`-10000.0`) prior to attention softmax. Weighted first- and second-order moments (mean and standard deviation) are concatenated into a `768`-dimensional utterance vector.

4. **Syllable-Rate Window Selection (`3–6 Hz`):**
   Unsegmented recordings frequently mix speech with silence, hold music, or background noise. Before running the neural network, the `panini_lid` Python package scores candidate 30-second windows by their 3-6 Hz amplitude-envelope modulation power (corresponding to human syllable rate) and averages softmax probabilities over the top three windows.

5. **Margin-Gated Abstention (`0.25` threshold):**
   Production routers need an explicit abstention signal. Panini-LID sets `is_reliable = False` whenever `(top1_prob - top2_prob) < 0.25` or when the winning class is one of `{no, sv, da}` (Norwegian, Swedish, Danish), allowing callers to route ambiguous or closely related Nordic audio to a general multilingual ASR model.

---

## 3. Scope and Provenance

- **Supported Task:** Single-label spoken language identification (`99` classes, `af` to `zu` including `yue`). It does not transcribe speech or segment intra-clip code-switching.
- **Third-Party Attribution:** Encoder stem and transformer layers are derived from `openai/whisper-tiny` (Apache-2.0). See [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) and [`docs/ARCHITECTURE.md`](ARCHITECTURE.md).
