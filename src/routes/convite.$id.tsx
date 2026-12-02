import { createFileRoute } from "@tanstack/react-router";
import { StudioRoom } from "@/components/studio/studio-room";

export const Route = createFileRoute("/convite/$id")({
  head: () => ({
    meta: [
      { title: "Convite para o estúdio — Wave Link" },
      { name: "description", content: "Você foi convidado para uma transmissão ao vivo no Wave Link." },
      { property: "og:title", content: "Convite para o estúdio — Wave Link" },
      { property: "og:description", content: "Você foi convidado para uma transmissão ao vivo no Wave Link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GuestStudio,
});

function GuestStudio() {
  const { id } = Route.useParams();
  return <StudioRoom studioId={id} role="guest" />;
}
