import { z } from 'zod';
import { SCHEMA_VERSION, type Scenario } from '@hockey-strat/engine';

/** Validation des données importées / relues (fichiers partagés, stockage local). */
const vec = z.object({ x: z.number().finite(), y: z.number().finite() });
const team = z.enum(['home', 'away']);
const carry = z.enum(['carry', 'small', 'wide', 'protect']);

const move = z.object({
  path: z.array(vec),
  style: carry.optional(),
  speed: z.number().positive().optional(),
  delay: z.number().min(0).optional(),
  backwards: z.boolean().optional(),
});

const delay = z.number().min(0).optional();
const speed = z.number().positive().optional();
const puckAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pass'), to: z.string(), delay, speed }),
  z.object({ type: z.literal('shot'), target: vec, delay, speed }),
  z.object({
    type: z.literal('loose'),
    path: z.array(vec),
    pickup: z.string().optional(),
    delay,
    speed,
  }),
  z.object({ type: z.literal('take'), by: z.string(), delay }),
]);

type StepShape = z.ZodType<unknown>;
const step: StepShape = z.lazy(() =>
  z.object({
    id: z.string(),
    title: z.string().optional(),
    note: z.string().optional(),
    duration: z.number().positive().optional(),
    moves: z.record(z.string(), move),
    puck: puckAction.optional(),
    stickUp: z.array(z.string()).optional(),
    decision: z
      .object({
        prompt: z.string(),
        options: z.array(
          z.object({
            id: z.string(),
            label: z.string(),
            icon: z.string().optional(),
            correct: z.boolean(),
            feedback: z.string().optional(),
            outcome: z.array(step).optional(),
          }),
        ),
      })
      .optional(),
  }),
);

export const scenarioSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  surface: z.string(),
  players: z.array(
    z.object({
      id: z.string(),
      team,
      role: z.enum(['skater', 'goalie']),
      label: z.string(),
      pos: vec,
      facing: z.number().optional(),
      focus: z.boolean().optional(),
      hand: z.enum(['left', 'right']).optional(),
      reach: z.number().positive().optional(),
      autoGuard: z.boolean().optional(),
    }),
  ),
  puck: z.union([z.object({ carrier: z.string() }), z.object({ pos: vec }), z.null()]),
  markers: z.array(z.object({ id: z.string(), kind: z.literal('cone'), pos: vec })).default([]),
  steps: z.array(step),
  drawings: z
    .array(
      z.object({
        id: z.string(),
        stepId: z.string().nullable(),
        points: z.array(vec),
        color: z.string(),
        width: z.number(),
        arrow: z.boolean().optional(),
      }),
    )
    .default([]),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
});

export function parseScenario(data: unknown): Scenario | null {
  const r = scenarioSchema.safeParse(data);
  return r.success ? (r.data as Scenario) : null;
}
