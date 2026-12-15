import {
  ConnectResult,
  ImageEncoder,
  NiimbotBluetoothClient,
  PageColorType,
  PrinterModel
} from "@mmote/niimbluelib";

const SUCCESSFUL_CONNECTIONS = new Set([
  ConnectResult.Connected,
  ConnectResult.ConnectedNew,
  ConnectResult.ConnectedV3
]);
const SUPPORTED_MODELS = new Set([PrinterModel.B1, PrinterModel.B21_PRO]);

export function getBluetoothSupportMessage() {
  if (!globalThis.isSecureContext) {
    return "La connexion Bluetooth nécessite HTTPS ou localhost.";
  }
  if (!NiimbotBluetoothClient.isAvailable()) {
    return "Web Bluetooth n’est pas disponible dans ce navigateur. Utilisez Chrome ou Edge sur ordinateur, ou Chrome sur Android.";
  }
  return "";
}

export function getPrinterErrorMessage(error) {
  if (error instanceof AggregateError) {
    return error.errors.map(getPrinterErrorMessage).join(" ");
  }
  if (error instanceof Error) {
    if (error.name === "NotFoundError" || error.name === "AbortError") {
      return "Aucune imprimante n’a été sélectionnée.";
    }
    return error.message;
  }
  return String(error);
}

export class NiimbotPrinter {
  constructor(onDisconnect = () => {}) {
    this.client = null;
    this.deviceName = "";
    this.disconnectListener = null;
    this.onDisconnect = onDisconnect;
  }

  isConnected() {
    return Boolean(this.client?.isConnected());
  }

  getModelName() {
    const model = this.client?.getModelMetadata()?.model;
    if (model === PrinterModel.B1) return "NIIMBOT B1";
    if (model === PrinterModel.B21_PRO) return "NIIMBOT B21 Pro";
    return "";
  }

  getDpi() {
    return this.client?.getModelMetadata()?.dpi;
  }

  async connect() {
    const supportMessage = getBluetoothSupportMessage();
    if (supportMessage) throw new Error(supportMessage);
    if (this.isConnected()) return this.deviceName;

    const client = new NiimbotBluetoothClient();
    const handleDisconnect = () => {
      if (this.client === client) {
        this.client = null;
        this.deviceName = "";
        this.disconnectListener = null;
        this.onDisconnect();
      }
      client.off("disconnect", handleDisconnect);
    };
    this.client = client;
    this.disconnectListener = handleDisconnect;
    client.on("disconnect", handleDisconnect);

    try {
      const connection = await client.connect();
      if (!client.isConnected() || !SUCCESSFUL_CONNECTIONS.has(connection.result)) {
        throw new Error("L’imprimante n’a pas confirmé la connexion.");
      }
      if (!SUPPORTED_MODELS.has(client.getModelMetadata()?.model)) {
        throw new Error("Le périphérique sélectionné n’est pas une NIIMBOT B1 ou B21 Pro prise en charge.");
      }

      this.deviceName = connection.deviceName?.trim() || "";
      return this.deviceName || "Nom Bluetooth non communiqué";
    } catch (error) {
      client.off("disconnect", handleDisconnect);
      if (this.disconnectListener === handleDisconnect) this.disconnectListener = null;
      if (this.client === client) this.client = null;
      this.deviceName = "";

      if (client.isConnected()) {
        try {
          await client.disconnect();
        } catch (cleanupError) {
          throw new AggregateError([error, cleanupError], "La connexion a échoué et n’a pas pu être fermée proprement.");
        }
      }
      throw error;
    }
  }

  async disconnect() {
    const client = this.client;
    if (!client) return;

    const listener = this.disconnectListener;
    if (listener) client.off("disconnect", listener);
    this.disconnectListener = null;
    try {
      await client.disconnect();
      if (this.client === client) {
        this.client = null;
        this.deviceName = "";
      }
    } catch (error) {
      if (client.isConnected()) {
        if (listener) {
          client.on("disconnect", listener);
          this.disconnectListener = listener;
        }
      } else if (this.client === client) {
        this.client = null;
        this.deviceName = "";
      }
      throw error;
    }
  }

  async printCanvas(canvas, quantity) {
    const client = this.client;
    if (!client?.isConnected()) throw new Error("L’imprimante n’est pas connectée.");

    const model = client.getModelMetadata();
    if (!model || !SUPPORTED_MODELS.has(model.model)) {
      throw new Error("Connectez une NIIMBOT B1 ou B21 Pro prise en charge.");
    }
    const printTaskType = client.getPrintTaskType();
    if (!printTaskType) throw new Error("Aucune tâche d’impression compatible n’a été détectée.");

    const pageColor = PageColorType.SingleColor;
    const encodedImage = ImageEncoder.encodeCanvas(canvas, pageColor, model.printDirection);
    const printheadWidth = client.getPrinterInfo().printheadWidth;
    if (printheadWidth && encodedImage.cols > printheadWidth) {
      throw new Error("L’étiquette dépasse la largeur d’impression détectée.");
    }

    const task = client.protocol.newPrintTask(printTaskType, {
      totalPages: quantity,
      pageColor,
      density: model.densityDefault,
      statusPollIntervalMs: 300,
      statusTimeoutMs: 15_000,
      pageTimeoutMs: 20_000
    });

    try {
      await task.printInit();
      await task.printPage(encodedImage, quantity);
      await task.waitForPageFinished();
      await task.waitForFinished();
    } catch (error) {
      try {
        await task.printEnd();
      } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], "L’impression a échoué et la session imprimante n’a pas pu être terminée.");
      }
      throw error;
    }

    const printEnded = await task.printEnd();
    if (!printEnded) throw new Error("L’imprimante n’a pas confirmé la fin de l’impression.");
  }
}
