"use client";

/**
 * @name Profile Photo
 * @description Upload, change or remove your photo, and see it at once beside your name in a chat and in the @ list. Initials show when there is none.
 * @tags must-have, versatile, avatars, upload, profile, chat, mention
 * @height 560
 * @deps motion, radix-ui
 * @source src/components/person-avatar.tsx
 * @note The picture is cut to a 256px square in the browser, so the original and its location details never leave it. Portraits are from Unsplash, credited in CREDITS.md. In Gustflow the circle looks up the photo by personId; here it takes a src.
 */
import { useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Camera } from "lucide-react";
import { PersonAvatar } from "@/components/person-avatar";
import { SPRING, tween } from "@/lib/motion";

const SIDE = 256;

const PEOPLE = [
  { id: "mei", name: "Chong Mei Ling", src: "/people/mei.jpg" },
  { id: "kumar", name: "Kumar Selvam", src: "/people/kumar.jpg" },
  { id: "siti", name: "Siti Aminah", src: "/people/siti.jpg" },
  { id: "wong", name: "Wong Kah Wai", src: "/people/wong.jpg" },
  { id: "support", name: "Gustflow Support", src: null },
];

/** The middle square of the picture, made small in the browser. */
async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  try {
    const side = Math.min(picture.width, picture.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const draw = canvas.getContext("2d")!;
    draw.fillStyle = "#fff";
    draw.fillRect(0, 0, SIDE, SIDE);
    draw.imageSmoothingQuality = "high";
    draw.drawImage(
      picture,
      (picture.width - side) / 2,
      (picture.height - side) / 2,
      side,
      side,
      0,
      0,
      SIDE,
      SIDE,
    );
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    picture.close();
  }
}

/** The circle, with the old photo giving way to the new one. */
function Swap({
  name,
  src,
  className,
}: {
  name: string;
  src: string | null;
  className: string;
}) {
  return (
    <span className="relative grid shrink-0">
      <AnimatePresence initial={false}>
        <motion.span
          key={src ?? "initials"}
          className="col-start-1 row-start-1"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={SPRING.snappy}
        >
          <PersonAvatar name={name} src={src} className={className} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

export default function ProfilePhoto({
  name = "Nur Farah",
  photo = "/people/farah.jpg",
}: {
  name?: string;
  photo?: string | null;
}) {
  const [src, setSrc] = useState<string | null>(photo);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setSrc(await shrink(file));
    } catch {
      setError("This picture could not be read. Try a JPG or PNG.");
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="grid min-h-[560px] place-items-center bg-background p-6 text-foreground">
        <div className="grid w-full max-w-3xl gap-10 md:grid-cols-[1fr_1.2fr]">
          <section>
            <h2 className="text-sm font-medium">Your photo</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Colleagues see it beside your name.
            </p>
            <div className="mt-5 flex items-center gap-4">
              <button
                type="button"
                onClick={() => input.current?.click()}
                aria-label="Choose a photo"
                className="group relative rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <Swap name={name} src={src} className="size-20 text-xl" />
                <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Camera className="size-5" aria-hidden />
                </span>
              </button>
              <input
                ref={input}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                aria-label="Profile photo"
                onChange={(e) => {
                  void choose(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  className="h-9 rounded-md border bg-background px-3 text-sm font-medium transition hover:bg-accent active:scale-[0.97]"
                >
                  {src ? "Change photo" : "Upload a photo"}
                </button>
                {src && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setSrc(null);
                    }}
                    className="h-9 rounded-md px-3 text-sm font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground active:scale-[0.97]"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-destructive">
                {error}
              </p>
            )}

            <p className="mt-10 mb-2 text-xs text-muted-foreground">
              Mention someone
            </p>
            <ul className="rounded-lg border bg-popover p-1">
              {[{ id: "me", name, src }, ...PEOPLE].map((p, i) => (
                <motion.li
                  key={p.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...tween("base"), delay: i * 0.03 }}
                >
                  <button
                    type="button"
                    className="flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent"
                  >
                    <Swap name={p.name} src={p.src} className="" />
                    <span className="truncate">{p.name}</span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </section>

          <section className="flex flex-col justify-end gap-4 text-sm">
            <Message name="Chong Mei Ling" src="/people/mei.jpg" at="9:12">
              The Kepong order is short by two boxes. Can someone check?
            </Message>
            <Message name={name} src={src} at="9:14">
              I am at the store now, give me five minutes.
            </Message>
            <Message name="Kumar Selvam" src="/people/kumar.jpg" at="9:15">
              They were on the second rack last night.
            </Message>
            <Message name={name} src={src} at="9:21">
              Found them. The order is complete.
            </Message>
            <Message name="Gustflow Support" src={null} at="9:22">
              This task moved to Ready to send.
            </Message>
          </section>
        </div>
      </div>
    </MotionConfig>
  );
}

function Message({
  name,
  src,
  at,
  children,
}: {
  name: string;
  src: string | null;
  at: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Swap name={name} src={src} className="size-7 text-[10px]" />
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-muted px-3 py-2">
        <p className="flex items-baseline gap-2 text-xs">
          <span className="font-medium">{name}</span>
          <span className="text-muted-foreground tabular-nums">{at}</span>
        </p>
        <p className="mt-0.5">{children}</p>
      </div>
    </div>
  );
}
