---
name: Gemini image compositing for identity-preserving tasks
description: Multi-image compositing (e.g. virtual try-on — person photo + product photo) needs the pro image model, not flash, or it silently ignores the person photo.
---

When compositing two images where one input's identity (a specific person's face/body) must be preserved in the output (e.g. virtual try-on: customer photo + garment product photo → customer wearing garment), `gemini-2.5-flash-image` ("nano banana") frequently fails silently: it ignores the reference photo entirely and just reproduces whatever person appears in the *other* input image (e.g. the retailer's own model in a product photo), even with an explicit, emphatic prompt telling it not to.

**Why:** Verified via direct before/after screenshot comparison — flash-image output was byte-different but depicted the wrong person's face/hair/background on ~2 separate prompt attempts (including one prompt that explicitly said "ignore the model in image 2"). Switching only the model name to `gemini-3-pro-image-preview` (nano banana pro), same prompt, same inputs, fixed it immediately — output correctly showed the actual reference-photo person's face, hair, skin tone, and background.

**How to apply:** For any multimodal image task where a specific subject's identity must carry through from one input image into the output (virtual try-on, face-preserving edits, personalized compositing), default to `gemini-3-pro-image-preview` over flash-image, even though pro is slower/costlier. Reserve flash-image for tasks with no identity-preservation requirement (style transfer, background generation, non-personalized composites). Always spot-check output against the reference input visually — don't assume prompt compliance from the model succeeding without error.
