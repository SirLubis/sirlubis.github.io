import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CHARTS, KINDS, missingText, PLACES } from './lib/content';
import { CATEGORIES } from './lib/gallery';

// strictObject menolak nama kolom yang salah ketik, misalnya "publised".
const draftText = z.strictObject({
  id: z.string(),
  en: z.string().optional(),
  ja: z.string().optional(),
  zh: z.string().optional(),
  es: z.string().optional(),
  pt: z.string().optional(),
  hi: z.string().optional(),
});
const text = draftText.extend({ id: z.string().trim().min(1, 'Teks Indonesia wajib diisi') });

const visibility = {
  published: z.boolean(),
  group: z.boolean(),
  groupPermission: z.boolean().default(false),
  sample: z.boolean().default(false),
};

const location = z.strictObject({
  place: text,
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

const projects = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/projects' }),
  schema: ({ image }) =>
    z
      .strictObject({
        title: draftText,
        summary: draftText.optional(),
        goal: draftText,
        role: draftText,
        result: draftText,
        challenge: draftText,
        tools: z.array(z.string()).default([]),
        images: z
          .array(
            z.strictObject({
              src: image(),
              alt: text,
              caption: text.optional(),
              /** Langkah kerja yang dibuktikan gambar ini, mulai dari 1. */
              step: z.number().int().min(1).optional(),
              place: z.enum(PLACES).optional(),
            }),
          )
          .default([]),
        figures: z.array(z.strictObject({ value: z.number(), label: text })).default([]),
        features: z.array(z.strictObject({ title: text, note: text })).default([]),
        steps: z.array(text).default([]),
        findings: z
          .array(z.strictObject({ title: text, note: text, chart: z.enum(CHARTS).optional() }))
          .default([]),
        demoUrl: z.url().optional(),
        repoUrl: z.url().optional(),
        kind: z.enum(KINDS).optional(),
        icon: image().optional(),
        location: location.optional(),
        featuredOrder: z.number().optional(),
        ...visibility,
      })
      .superRefine((project, ctx) => {
        project.images.forEach(({ step, place }, i) => {
          if (step && step > project.steps.length) {
            ctx.addIssue({
              code: 'custom',
              path: ['images', i, 'step'],
              message: `Tidak ada langkah ke-${step} di "steps"`,
            });
          }
          if (i > 0 && !step && !place) {
            ctx.addIssue({
              code: 'custom',
              path: ['images', i],
              message: 'Tulis "step" (langkah ke berapa yang dibuktikan gambar ini) atau "place" supaya gambarnya tampil',
            });
          }
        });
        if (!project.published) return;
        for (const field of missingText(project)) {
          ctx.addIssue({
            code: 'custom',
            path: [field, 'id'],
            message: `Isi "${field}" dalam bahasa Indonesia dulu, baru ubah published menjadi true`,
          });
        }
      }),
});

const gallery = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/gallery' }),
  schema: ({ image }) =>
    z.strictObject({
      category: z.enum(CATEGORIES),
      title: text,
      note: text.optional(),
      alt: text,
      src: image(),
      ...visibility,
    }),
});

const sample = z.boolean().default(false);

const profile = defineCollection({
  loader: glob({ pattern: 'profile.yaml', base: './src/content/profile' }),
  schema: ({ image }) =>
    z.strictObject({
      name: z.string(),
      photo: image().optional(),
      headline: text,
      about: draftText,
      learning: draftText.optional(),
      /** Bidang magang atau kerja yang dicari. Judulnya "Mencari magang" ada di src/i18n/ui. */
      seeking: draftText.optional(),
      education: z
        .array(
          z.strictObject({
            institution: z.string(),
            program: text.optional(),
            period: text.optional(),
            /** Fakultas, kegiatan, atau hal lain yang perlu disebut. */
            note: text.optional(),
            location: location.optional(),
            sample,
          }),
        )
        .default([]),
      /** Aplikasi yang biasa dipakai, di luar alat yang sudah tertulis di karyanya. */
      apps: z.array(z.string()).default([]),
      method: draftText.optional(),
      skills: z
        .array(
          z.strictObject({
            name: text,
            note: text.optional(),
            tools: z.array(z.string()).default([]),
            works: z.array(z.string()).default([]),
            picture: image().optional(),
            sample,
          }),
        )
        .default([]),
      experience: z
        .array(
          z.strictObject({
            organization: z.string(),
            /** Kepanjangan atau penjelasan singkat organisasinya. */
            about: text.optional(),
            /** Dari yang terbaru. */
            roles: z
              .array(
                z.strictObject({
                  period: z.string(),
                  title: text,
                  unit: z.string().optional(),
                  description: text.optional(),
                }),
              )
              .min(1),
            sample,
          }),
        )
        .default([]),
      certificates: z
        .array(
          z.strictObject({
            title: text,
            issuer: z.string(),
            year: z.string(),
            proofUrl: z.url().optional(),
            sample,
          }),
        )
        .default([]),
      /** Nama file di folder public untuk tiap bahasa. */
      cvFile: text.optional(),
      email: z.email().optional(),
      linkedin: z.url().optional(),
      github: z.url().optional(),
    }),
});

export const collections = { projects, gallery, profile };
