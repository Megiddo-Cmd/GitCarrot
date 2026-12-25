import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { useEffect } from "react";
import { toast } from "sonner";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { loginErrorMessage } from "./const";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import ProjectDetail from "./pages/ProjectDetail";
import ProjectNew from "./pages/ProjectNew";
import ChatList from "./pages/ChatList";
import ChatRoom from "./pages/ChatRoom";
import Drop from "./pages/Drop";
import RandomBox from "./pages/RandomBox";
import MyGitdang from "./pages/MyGitdang";
import AdminFlags from "./pages/AdminFlags";

function Router() {
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/projects/new"} component={ProjectNew} />
      <Route path={"/projects/:id"} component={ProjectDetail} />
      <Route path={"/chat"} component={ChatList} />
      <Route path={"/chat/:roomId"} component={ChatRoom} />
      <Route path={"/drop"} component={Drop} />
      <Route path={"/random"} component={RandomBox} />
      <Route path={"/me"} component={MyGitdang} />
      <Route path={"/admin/flags"} component={AdminFlags} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    const message = loginErrorMessage();
    if (message) toast.error(message);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
