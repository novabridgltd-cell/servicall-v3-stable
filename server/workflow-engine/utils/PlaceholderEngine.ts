/**
 * PLACEHOLDER ENGINE
 * Moteur centralisé et sécurisé de résolution des placeholders.
 * ✅ BLOC 6 : {var} et {{var}}, Résolution runtime, Sécurité absolue.
 */
import type { FinalExecutionContext } from "../structured-types";
import { Logger } from "./Logger";

type Resolvable = string | number | boolean | null | undefined | Record<string, unknown> | unknown[];

export class PlaceholderEngine {
  private static logger = new Logger("PlaceholderEngine");

  /**
   * Résout les placeholders dans un objet de configuration ou une chaîne.
   */
  static resolve(config: Resolvable, context: FinalExecutionContext): Resolvable {
    if (config === null || config === undefined) return config;
    if (typeof config === "string") {
      return this.resolveString(config, context);
    }
    if (Array.isArray(config)) {
      return config.map(item => this.resolve(item as Resolvable, context));
    }
    if (typeof config === "object") {
      const resolved: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(config as Record<string, unknown>)) {
        resolved[key] = this.resolve(value as Resolvable, context);
      }
      return resolved;
    }
    return config;
  }

  /**
   * Résout les placeholders dans une chaîne de caractères.
   * Supporte {var} et {{var}}.
   */
  private static resolveString(str: string, context: FinalExecutionContext): string {
    return str.replace(/\{\{?([^}]+)\}?\}/g, (_match, path: string) => {
      const trimmedPath = path.trim();

      // ✅ FIX: Support des ternaires simples
      // Exemple: {{variables.score >= 70 ? "qualified" : "rejected"}}
      if (trimmedPath.includes('?') && trimmedPath.includes(':')) {
        return this.resolveTernary(trimmedPath, context);
      }

      const parts = trimmedPath.split(".");

      // ✅ PROTECTION : Allowlist de racines autorisées
      const allowedRoots: ReadonlyArray<string> = [
        "prospect", "caller", "event", "ai", "variables", "tenant", "call",
        "firstName", "lastName", "email", "phone", "last_message", "transcription",
        "ai_score", "ai_summary", "business_entities", "appointment", "visit", "property"
      ];

      const root = parts[0] ?? "";
      if (!root || !allowedRoots.includes(root)) {
        this.logger.error(`Accès à une racine non autorisée : ${root ?? 'undefined'}`);
        throw new Error(`Security Violation: Access to variable "${root ?? 'undefined'}" is forbidden in placeholders`);
      }

      // Résolution de la racine à partir du contexte structuré
      let value: any;
      switch (root) {
        case 'event': value = context.event; break;
        case 'tenant': value = context.tenant; break;
        case 'prospect': value = context.variables.prospect; break;
        case 'call': value = context.variables.call; break;
        case 'ai': value = context.variables.ai; break;
        case 'variables': value = context.variables; break;
        default: value = context.variables[root]; break;
      }

      // Navigation dans le chemin restant
      const remainingParts = parts.slice(1);
      for (const part of remainingParts) {
        if (value === undefined || value === null) break;
        value = (value as Record<string, unknown>)[part];
      }

      if (value === undefined || value === null) {
        this.logger.warn(`Variable manquante ou nulle : ${trimmedPath}`);
        return "";
      }

      return String(value);
    });
  }

  /**
   * ✅ FIX: Résolution simplifiée des ternaires
   */
  private static resolveTernary(expression: string, context: FinalExecutionContext): string {
    try {
      const [condition, branches] = expression.split('?');
      const [trueVal, falseVal] = branches.split(':');
      
      // On résout la condition (ex: variables.score >= 70)
      const conditionParts = condition.trim().split(/\s+/);
      const varPath = conditionParts[0];
      const operator = conditionParts[1];
      const targetValue = parseFloat(conditionParts[2]);

      // On récupère la valeur de la variable
      const currentVal = parseFloat(this.resolveString(`{{${varPath}}}`, context));

      let result = false;
      if (operator === '>=' ) result = currentVal >= targetValue;
      else if (operator === '>') result = currentVal > targetValue;
      else if (operator === '<=') result = currentVal <= targetValue;
      else if (operator === '<') result = currentVal < targetValue;
      else if (operator === '==' || operator === '===') result = currentVal === targetValue;

      const finalValue = result ? trueVal.trim() : falseVal.trim();
      return finalValue.replace(/['"]/g, ''); // Nettoyer les quotes
    } catch (e) {
      this.logger.error('Failed to resolve ternary', { expression, error: e });
      return "";
    }
  }
}
