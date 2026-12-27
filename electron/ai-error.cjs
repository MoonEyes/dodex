/** Erreur dont le message est écrit pour la personne qui utilise DODEX. */
class AiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

module.exports = { AiError };
