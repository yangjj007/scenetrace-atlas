# Exhibit verification

## Scope

The default gallery shows 40 reviewed complete scenes from the 80-scene FakePic-1K pilot. Each has one RAISE photograph and ten generated images, including one team-generated FLUX.1-schnell counterpart. The Full study switch opens the original gallery of 44 reviewed complete scenes from the 859-scene expansion, with nine generated images per scene. A bubble identifies one image. Circle size and screen position are compositional. The samples support inspecting individual comparisons.

## Pilot update

The final report uses FakePic-1K for the 880-image pilot and reports the 8,590-image primary expansion separately. Checked the updated report against the course repository and the private Hugging Face release. Counted 80 complete scene families and matched all 880 pilot feature rows to the pilot manifest. Reviewed candidate contact sheets, kept 32 scenes from the report mosaic, and selected eight other pilot scenes to keep the public exhibit at 440 images across 40 complete families. Each displayed pilot PNG matched the checksum in the pilot manifest before resizing.

Verified the dimensions and attribution on all 880 public exhibit thumbnails across the two cohorts. For the pilot's cherry-blossom scene, independently recomputed 7.6652 bits and 4.38% edge density for the RAISE photograph, and 7.6437 bits and 2.76% for the FLUX image, on the 512 × 512 pilot PNGs. The expansion values below use the 224 × 224 study PNGs.

## Design choice

Two candidate views informed the implementation. A metric plot would show whether a generator’s edge density or image entropy moves up or down across scenes. The matched-image atlas instead lets a viewer select a specific image and compare its appearance with the camera reference for that same scene. The atlas better serves the question about visual variation under a shared description and preserves the visual vocabulary of slide 2.

## Checks performed

1. Counted actual primary PNG members across the camera and nine generator archives and cross-checked their identities against the independently read feature rows. Found **859 distinct camera scenes**, **9 generators**, and **7,731 generated images**. Every generator has exactly 859 images. This yields **8,590 primary images**. Around **10k** in the dataset name includes additional renderings and pilot images beyond this primary comparison.
2. Checked the release checksums of the coverage and feature CSVs against the pinned checksum inventory. Verified the source PNG SHA-256 for **all 440 exhibited images** before re-encoding. Compared hashes with the original slide sample wherever the selection overlapped. The exhibit contains exactly 44 thumbnails for each of 10 sources, with no repeated paths or missing members.
3. Recomputed two visual measurements directly from the original normalized pixels of the cherry-blossom scene `r000da54ft` using the project’s feature extractor. The values below agree with the manifest to its displayed precision.

| Source | Tonal entropy (bits) | Edge density (fraction of pixels) |
|---|---:|---:|
| RAISE camera | 7.7087 | 0.227280 |
| DALL·E 2 | 7.6726 | 0.197046 |
| Stable Diffusion XL | 7.5298 | 0.060268 |

Entropy uses a 256-bin grayscale histogram and a base-two logarithm. Edge density is the fraction of pixels where the sum of absolute horizontal and vertical grayscale gradients exceeds 0.15. Feature values come from the original 224 × 224 normalized PNGs. WebP encoding is a display-only adaptation.

## Edge cases and corrections

- Six of the original 44 slide candidates had a positive prompt-people flag. The visual check also found a skateboarder in a group with a negative flag. A source-level flag alone missed this case. Reviewed all ten images of each candidate set on contact sheets. Selected 29 original slide scenes and 15 additional verified scene families from the same release, excluding flagged scenes and ambiguous subjects. The public sample uses a fixed allowlist.
- Tested an unrecognized source ID against all 44 families. No generated records matched. A valid camera-only filter contains exactly 44 photos; each single generator filter also contains exactly 44 generated images.
- Confirmed that every emitted WebP opens at 224 × 224 pixels, every prompt and title is populated, and each image carries source-specific rights metadata. The 440 thumbnails occupy 4,291,982 bytes.

The build script rejects incomplete source sets, duplicate feature identities, release checksum mismatches, unexpected image dimensions and stale media from a different selection. The exhibit can be served using the included assets without access to the team’s private dataset.

## Published app

The public gallery served all 440 thumbnail URLs as WebP images. In the browser, the Camera filter showed 44 images, the AI filter 396, and a single generator 44. Switching the cherry-blossom comparison from DALL·E 2 to SDXL changed its displayed entropy from 7.67 to 7.53 bits while the camera reference stayed at 7.71 bits. The Streamlit edition opened the same comparison in its live component. Desktop mouse selection, keyboard opening and the 390-pixel mobile layout were also checked.

## Full-screen interaction

At 1440 × 900 and 390 × 844, a one-viewport scroll moved from the cover to an atlas canvas exactly as wide and tall as the viewport. The desktop Streamlit component also occupied its entire 1280 × 800 host viewport. Opening a scene, switching its generator, stepping to the next scene and closing the comparison preserved the scroll position.

All 440 tiles in the circular preview sheet were matched back to their individual WebP images by comparing the center crops. Larger circles and the hovered photo request the individual image for extra detail. The ambient animation pauses when the atlas is offscreen or a dialog is open. The reduced-motion setting leaves photo positions stationary.
