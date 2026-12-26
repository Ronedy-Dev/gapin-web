import { servePhoto } from "@/server/photos";
import { teamClient } from "@/server/staff";

// La session de l'équipe n'est envoyée que sous /equipe : les photos signalées passent par cette adresse
export async function GET(request: Request, { params }: RouteContext<"/equipe/photos/[...key]">) {
  return servePhoto(request, (await params).key, teamClient);
}
