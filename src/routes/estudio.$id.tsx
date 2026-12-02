import { createFileRoute } from "@tanstack/react-router";
import { StudioRoom } from "@/components/studio/studio-room";

export const Route = createFileRoute("/estudio/$id")({
  head: () => ({
    meta: [
      { title: "Estúdio — Wave Link" },
      { name: "description", content: "Seu estúdio de áudio ao vivo no Wave Link." },
      { property: "og:title", content: "Estúdio — Wave Link" },
      { property: "og:description", content: "Seu estúdio de áudio ao vivo no Wave Link." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: HostStudio,
});

function HostStudio() {
  const { id } = Route.useParams();
  return <StudioRoom studioId={id} role="host" />;
}
