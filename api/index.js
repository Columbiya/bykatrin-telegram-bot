import { configDotenv } from "dotenv";
import TelegramBot from "node-telegram-bot-api";
import { Response } from "vercel";

import mongoose, { Schema } from "mongoose";

function serverless() {
  configDotenv();

  let activeId = null;
  const BOT_TO_COLUMBIYA_CHAT_ID = 1682458538;

  // cert statuses -
  // created - создан, но не активирован и не использован
  // activated - активирован (продан)
  // used - использован

  (async () => {
    try {
      mongoose
        .connect(
          "mongodb+srv://columbiyadev_db_user:m4ZdgzLBI5Ff7Ihx@cluster0.p6ftpcw.mongodb.net/?appName=Cluster0"
        )
        .then(run);
    } catch (e) {
      console.log("Could not establish connection with mongodb");
    }
  })();

  function run() {
    const certificateSchema = new Schema({
      id: String, // String is shorthand for {type: String}
      status: String,
      date: { type: Date, default: Date.now },
    });

    const Cert = new mongoose.model("new-year-certificate", certificateSchema);

    const token = process.env.TELEGRAM_BOT_TOKEN;

    const bot = new TelegramBot(token, {
      polling: {
        params: {
          allowed_updates: ["message", "callback_query"], // Include callback_query
        },
      },
    });

    bot.on("callback_query", async (q) => {
      const message = q.message;
      const data = q.data;

      const chatId = message.chat.id;

      bot.answerCallbackQuery(q.id);

      if (data === "cancel") {
        activeId = null;
        bot.sendMessage(chatId, "Отмена операции");
      } else if (data === "activate") {
        await Cert.findOneAndUpdate(
          { number: activeId },
          { $set: { status: "activated" } },
          { new: true }
        );
        bot.sendMessage(
          chatId,
          `Сертификат с номером ${activeId} активирован успешно`
        );
      } else if (data === "use") {
        await Cert.findOneAndUpdate(
          { number: activeId },
          { $set: { status: "used" } },
          { new: true }
        );
        bot.sendMessage(
          chatId,
          `Сертификат с номером ${activeId} использован успешно`
        );
      }
    });

    bot.on("polling_error", (err) => {
      bot.sendMessage(BOT_TO_COLUMBIYA_CHAT_ID, err.message);
    });

    bot.on("message", async (msg) => {
      const chatId = msg.chat.id;
      const certId = msg.text;
      activeId = certId;

      const certWithId = await Cert.findOne({ number: certId });

      if (!certWithId) {
        return bot.sendMessage(
          chatId,
          "указанный номер сертификата не существует"
        );
      }

      // Define the inline keyboard buttons
      const options = {
        reply_markup: {
          inline_keyboard: [],
        },
      };

      if (certWithId.status === "created") {
        options.reply_markup.inline_keyboard.push([
          { text: "Активировать", callback_data: "activate" },
          { text: "Отмена", callback_data: "cancel" },
        ]);
        bot.sendMessage(chatId, `Указанный сертификат еще не активирован`);
        bot.sendMessage(chatId, "Выберите действие:", options);
      } else if (certWithId.status === "activated") {
        options.reply_markup.inline_keyboard.push([
          { text: "Использовать", callback_data: "use" },
          { text: "Отмена", callback_data: "cancel" },
        ]);
        bot.sendMessage(
          chatId,
          `Указанный сертификат активирован, выберите действие`,
          options
        );
      } else if (certWithId.status === "used") {
        bot.sendMessage(
          chatId,
          `Сертификат использован. Клиент пытается обмануть`
        );
      }
    });
  }
}

export default serverless;
