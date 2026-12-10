# CDGuard durian leaf classifier — source attribution

Training images and the six bundled reference images:

Nguyen Thanh Truong and Nguyen Xuan Linh (2025), **A Vietnamese Durian Leaf Disease Image Dataset for Agricultural Diagnosis**, version 2, DOI 10.17632/pxzvksbwnj.2.

Source: https://data.mendeley.com/datasets/pxzvksbwnj/2

Dataset license: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/

Changes: images resized/normalized for model training; horizontal flips on training data only; reference images oriented using EXIF and re-encoded as JPEG. Individual reference filenames are recorded in ../../leaf-reference/attribution.json.

Architecture and pretrained backbone: torchvision 0.21.0 MobileNetV3 Small, MobileNet_V3_Small_Weights.IMAGENET1K_V1, https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.mobilenet_v3_small.html

Torchvision code license: BSD 3-Clause. Pretrained weights and their source data require separate license consideration; the CC BY 4.0 declaration above applies to the durian image dataset, not all model components.

Browser inference: ONNX Runtime Web 1.30.0, MIT, https://github.com/microsoft/onnxruntime

Model training/evaluation procedure and limitations: docs/LEAF_DISEASE_AI.md in the CDGuard source project.
