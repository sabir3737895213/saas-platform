import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { type Message, type Instance, type Contact } from "@shared/schema";
import { MessageSquare, Send, Filter } from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

const ALL = "__all__";

function getInitials(name: string) {
  return name.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
}

export default function Messages() {
  const { toast } = useToast();
  const [filterInstance, setFilterInstance] = useState<string>(ALL);
  const [filterContact, setFilterContact] = useState<string>(ALL);
  const [sendInstance, setSendInstance] = useState<string>(ALL);
  const [sendContact, setSendContact] = useState<string>(ALL);
  const [newMessage, setNewMessage] = useState("");

  const { data: instances } = useQuery<Instance[]>({ queryKey: ["/api/instances"] });
  const { data: contacts } = useQuery<Contact[]>({ queryKey: ["/api/contacts"] });

  const selectedInstance = filterInstance === ALL ? "" : filterInstance;
  const selectedContact = filterContact === ALL ? "" : filterContact;

  const messagesUrl = `/api/messages${selectedInstance || selectedContact
    ? `?${new URLSearchParams({ ...(selectedInstance ? { instanceId: selectedInstance } : {}), ...(selectedContact ? { contactId: selectedContact } : {}) })}`
    : ""}`;

  const { data: messages, isLoading } = useQuery<Message[]>({
    queryKey: ["/api/messages", selectedInstance, selectedContact],
    queryFn: async () => {
      const res = await fetch(messagesUrl, { credentials: "include" });
      if (!res.ok) throw new Error(`${res.status}: ${res.statusText}`);
      return res.json();
    },
  });

  const sendMutation = useMutation({
    mutationFn: async () => {
      const instanceId = sendInstance === ALL ? instances?.[0]?.id : sendInstance;
      const contactId = sendContact === ALL ? undefined : sendContact;
      const res = await apiRequest("POST", "/api/messages", {
        instanceId,
        contactId: contactId || undefined,
        direction: "outbound",
        content: newMessage,
        status: "sent",
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/messages"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      setNewMessage("");
      toast({ title: "Message sent" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const getContactName = (contactId: string | null) => {
    if (!contactId) return null;
    return contacts?.find(c => c.id === contactId)?.name;
  };

  const getInstanceName = (instanceId: string | null) => {
    if (!instanceId) return null;
    return instances?.find(i => i.id === instanceId)?.name;
  };

  const sortedMessages = [...(messages ?? [])].sort((a, b) =>
    new Date(a.timestamp!).getTime() - new Date(b.timestamp!).getTime()
  );

  return (
    <div className="p-6 space-y-6 overflow-auto h-full">
      <div>
        <h1 className="text-2xl font-bold">Messages</h1>
        <p className="text-muted-foreground text-sm mt-1">View and send messages across your instances</p>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Filter className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        <Select value={filterInstance} onValueChange={setFilterInstance}>
          <SelectTrigger className="w-48" data-testid="select-filter-instance">
            <SelectValue placeholder="All instances" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All instances</SelectItem>
            {instances?.map(i => (
              <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterContact} onValueChange={setFilterContact}>
          <SelectTrigger className="w-48" data-testid="select-filter-contact">
            <SelectValue placeholder="All contacts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All contacts</SelectItem>
            {contacts?.map(c => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-4">
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-16" />)}
            </div>
          ) : !sortedMessages.length ? (
            <div className="flex flex-col items-center justify-center py-24 text-muted-foreground border rounded-md">
              <MessageSquare className="w-12 h-12 mb-4 opacity-30" />
              <p className="text-lg font-medium mb-1">No messages yet</p>
              <p className="text-sm">Messages will appear here once you start sending</p>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedMessages.map(msg => {
                const isOutbound = msg.direction === "outbound";
                const contactName = getContactName(msg.contactId);
                return (
                  <div key={msg.id} className={`flex gap-3 ${isOutbound ? "flex-row-reverse" : "flex-row"}`} data-testid={`message-${msg.id}`}>
                    <Avatar className="w-8 h-8 flex-shrink-0">
                      <AvatarFallback className={`text-xs font-semibold ${isOutbound ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                        {isOutbound ? "ME" : (contactName ? getInitials(contactName) : "?")}
                      </AvatarFallback>
                    </Avatar>
                    <div className={`max-w-[70%] ${isOutbound ? "items-end" : "items-start"} flex flex-col gap-1`}>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs text-muted-foreground">
                          {isOutbound ? (getInstanceName(msg.instanceId) ?? "You") : (contactName ?? "Unknown")}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {msg.timestamp ? format(new Date(msg.timestamp), "MMM d, h:mm a") : ""}
                        </span>
                        <Badge variant={isOutbound ? "default" : "secondary"} className="text-xs">{msg.status}</Badge>
                      </div>
                      <div className={`px-4 py-2.5 rounded-lg text-sm whitespace-pre-wrap ${
                        isOutbound ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-muted rounded-tl-sm"
                      }`}>
                        {msg.content}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Card className="h-fit">
          <CardContent className="p-4 space-y-3">
            <p className="font-medium text-sm">Send Message</p>
            <Select value={sendInstance} onValueChange={setSendInstance}>
              <SelectTrigger data-testid="select-send-instance">
                <SelectValue placeholder="Select instance" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any instance</SelectItem>
                {instances?.map(i => (
                  <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={sendContact} onValueChange={setSendContact}>
              <SelectTrigger data-testid="select-send-contact">
                <SelectValue placeholder="Select contact (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>No specific contact</SelectItem>
                {contacts?.map(c => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              placeholder="Type your message…"
              rows={4}
              value={newMessage}
              onChange={e => setNewMessage(e.target.value)}
              data-testid="input-message-content"
            />
            <Button
              className="w-full"
              onClick={() => sendMutation.mutate()}
              disabled={!newMessage.trim() || sendMutation.isPending}
              data-testid="button-send-message"
            >
              <Send className="w-4 h-4 mr-2" />
              {sendMutation.isPending ? "Sending…" : "Send Message"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
