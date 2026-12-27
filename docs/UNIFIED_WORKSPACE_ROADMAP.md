# Unified Space Systems Workspace

Updated: 27 December 2026

## Product decision

The finished product is one coherent application and one landing page, not three unrelated apps linked from a directory. The Aether-Warp repository is the integration host. The original repositories remain preserved as source/provenance until their capabilities have been ported and parity-tested.

## Three systems and their target roles

| System | Target role in the unified workspace | Current verified integration state |
|---|---|---|
| Aether-Warp | Main application shell, AI model/agent orchestration, mission control, research, science feeds and shared engineering evidence | Primary host application |
| Aether Fleet Design Lab | Fleet catalogue, vessel records, spacecraft design, 3D exterior/interior inspection, blueprints and CAD workflows | Fleet Lab static route and six-vessel registry are integrated on the open integration branch; production route is not yet verified |
| Aegis-Yard | Specialist spacecraft engineering studio: 3D inspection, 4D build sequence, 5D cost/risk, CAD import/export and engineering analysis | Companion link and typed capability contract only; not yet runtime-merged |

## Required end-state

- One landing page and consistent responsive navigation.
- One workspace shell with three first-class modules, not three separate sign-in journeys.
- Shared project, vessel, component, drawing, analysis and evidence identifiers.
- A common SI-unit and coordinate-frame contract for all imported geometry.
- FreeCAD source documents remain authoritative; GLB is a visual derivative with a provenance sidecar and digest.
- 3D viewport supports orbit/360-degree inspection, component selection, cutaways/interior views and exploded assemblies.
- 4D timelines and 5D cost/risk views are linked to the same versioned project and component records.
- AI agents use role-based tool permissions, source provenance, bounded budgets and human approval for CAD writes or engineering sign-off.
- Existing app repositories remain read-only source references until migration parity is demonstrated; no credentials, private data or environment secrets are copied between apps.

## Integration sequence

1. **Workspace shell:** common navigation, module registry, route ownership, responsive layout and shared project context. Shared schema-v1 vessel contract and Aegis-Yard source adapter are now implemented and covered by tests.
2. **Fleet Lab parity:** verify the integrated route, registry and six-vessel catalogue; restore production route only through an approved release.
3. **Aegis capability inventory:** completed source audit in `docs/AEGIS_YARD_MIGRATION_AUDIT.md`; map reusable modules versus host duplicates and Firebase/AI boundaries.
4. **Shared engineering contracts:** schema-v1 vessel contract, Aegis adapter, six-vessel catalogue and in-app Aegis fleet panel are implemented; normalize component, CAD asset, analysis, schedule, cost, risk and evidence schemas next.
5. **Aegis module migration:** bring its 3D, CAD, 4D and 5D features into the host one capability at a time; keep the companion link until parity tests pass.
6. **Cross-module workflows:** create a vessel in Fleet Lab, open it in Aegis engineering tools, attach CAD/blueprints and evidence, then review it from the Aether-Warp AI/mission workspace.
7. **Release gate:** full CI, import-security tests, browser/mobile checks, authenticated preview verification and human approval before merge/deploy.

## Explicitly out of scope

- PayPal, subscriptions, billing plans and payment webhooks are not required for this engineering workspace. Do not add payment-provider credentials, payment flows or further billing features. Legacy PayPal webhook handlers, subscription state, UI, environment variables and tests have been removed from this integration branch; payment processing is out of scope.
- OrbitForge is not part of this project.
- No production merge/deploy, database mutation, paid provider usage or external submission without explicit approval.

## Verification boundaries

A route or capability is only called integrated after its source is in the host repository, automated tests cover its contract, the production build includes it, and the UI is verified in an accessible preview. A link to a companion application is not a merged module. Simulated physics, cost, risk, thermal or structural outputs must remain labelled as estimates until independently validated.
