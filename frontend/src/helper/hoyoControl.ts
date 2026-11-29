import { HoyoService as KafkaHoyoService } from "@bindings/sunbringer-launcher/internal/hoyo-service/kafka";
import { HoyoService as RemielleHoyoService } from "@bindings/sunbringer-launcher/internal/hoyo-service/remielle";

export type HoyoServerChoice = "remielle" | "kafka";

export function getHoyoService(server: HoyoServerChoice) {
    return server === "kafka" ? KafkaHoyoService : RemielleHoyoService;
}
