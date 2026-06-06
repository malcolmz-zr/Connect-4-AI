import { io } from "socket.io-client";
 
// Set REACT_APP_SERVER_URL in client/.env for production builds
const URL = process.env.REACT_APP_SERVER_URL || "http://localhost:8080";
const socket = io(URL);
 
export default socket;
