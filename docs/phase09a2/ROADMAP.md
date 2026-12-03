# Remaining verification and feature roadmap

- Standalone image crop and image filters are not rendered by the current Studio flow. This phase does not add them merely because ImageTools is imported.
- Validate actual approved product data and all product-policy combinations locally; this run uses six synthetic category fixtures.
- Calibrate mug mirror settings and provide the actual fonts before a real print-fidelity sign-off. The UI-created cart fixture currently fails the production plan's CALIBRATION gate; this guard was preserved.
- Complete authenticated save/cart journeys for every non-mug family, beyond the representative mug customer journey and the five non-mug validation/preview paths.
- Verify native iOS/Android keyboard, safe areas, gestures, and font loading on physical devices.
- Capture longer randomized A/B performance runs on a controlled workstation. Three samples per configuration establish a directional local comparison, not field performance or a site-wide pass.

No deployment, production Firebase, production Cloudinary, pricing change, or RC1 archive modification is authorized by this roadmap.
