const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http, { maxHttpBufferSize: 2e7 });
const mongoose = require('mongoose');

// --- データベース接続 ---
// RenderのEnvironmentで設定したMONGODB_URIを使用
const MONGODB_URI = process.env.MONGODB_URI;
if (MONGODB_URI) {
    mongoose.connect(MONGODB_URI).then(() => console.log("MongoDB接続完了"));
}

const ChatSchema = new mongoose.Schema({
    room: String,
    name: String,
    text: String,
    avatar: String,
    image: String,
    read: { type: Boolean, default: false },
    time: { type: Date, default: Date.now }
});
const Chat = mongoose.model('Chat', ChatSchema);

app.use(express.static(__dirname + '/public'));

io.on('connection', (socket) => {
    // 部屋に参加する処理
    socket.on('join room', async (roomName) => {
        socket.join(roomName);
        // その部屋の過去ログを100件取得
        const logs = await Chat.find({ room: roomName }).sort({ time: 1 }).limit(100);
        socket.emit('load log', logs);
    });

    socket.on('chat message', async (data) => {
        const newMsg = new Chat({
            room: data.room,
            name: data.name,
            text: data.text,
            avatar: data.avatar,
            image: data.image
        });
        const savedMsg = await newMsg.save();
        
        // 部屋の全員に送信（保存されたDBのIDを添える）
        io.to(data.room).emit('chat message', { ...data, _id: savedMsg._id, id: socket.id });
    });

    // 既読にする処理
    socket.on('mark read', async (msgId) => {
        await Chat.findByIdAndUpdate(msgId, { read: true });
        io.emit('update read', msgId);
    });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, "0.0.0.0", () => console.log(`Server running on ${PORT}`));