// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";

/// All timestamps use Unix seconds. Action bits: read=1, acknowledge=2.
/// Resource bits: project=1, budget=2, policy=4. Grant zero is reserved.
contract AgentRegistry {
    struct Agent { address owner; bytes32 publicKey; uint64 expiry; bool revoked; }
    struct Grant { bytes32 agent; uint256 parent; uint64 start; uint64 expiry; uint8 actions; uint8 resources; uint8 remaining; bool revoked; }
    mapping(bytes32 => Agent) private agents;
    mapping(uint256 => Grant) private grants;
    uint256 public count;
    event Registered(bytes32 indexed agent, address indexed owner);
    event IdentityRevoked(bytes32 indexed agent);
    event Issued(uint256 indexed id, bytes32 indexed agent, uint256 parent);
    event Revoked(uint256 indexed id);
    function registerAgent(bytes32 id, bytes32 key, uint64 expiry) external {
        require(key != 0 && id == keccak256(abi.encodePacked(key)), "key binding");
        require(agents[id].owner == address(0) && expiry > block.timestamp, "registration");
        agents[id] = Agent(msg.sender,key,expiry,false);
        emit Registered(id,msg.sender);
    }
    function revokeAgent(bytes32 id) external {
        require(agents[id].owner == msg.sender, "owner"); agents[id].revoked = true; emit IdentityRevoked(id);
    }
    function getAgent(bytes32 id) external view returns (Agent memory) {return agents[id];}
    function getGrant(uint256 id) external view returns (Grant memory) {return grants[id];}
    function isAgentActive(bytes32 id) public view returns (bool) {
        Agent storage a = agents[id]; return !a.revoked && a.expiry > block.timestamp;
    }
    function isGrantValid(uint256 id, uint8 action, uint8 resource) public view returns (bool) {
        if(id == 0 || id > count || action == 0 || resource == 0) return false;
        for(uint8 i=0;i<3;i++){
            Grant storage g=grants[id];
            if(g.revoked || block.timestamp < g.start || block.timestamp >= g.expiry || !isAgentActive(g.agent)
                || (g.actions & action) != action || (g.resources & resource) != resource) return false;
            if(g.parent == 0) return true;
            id=g.parent;
        }
        return false;
    }
    function issueGrant(bytes32 agent,uint8 actions,uint8 resources,uint64 expiry,uint8 depth) external returns(uint256) {
        require(msg.sender == agents[agent].owner && depth <= 2,"owner or depth");
        return add(agent,0,actions,resources,expiry,depth);
    }
    function delegateGrant(uint256 parent,bytes32 agent,uint8 actions,uint8 resources,uint64 expiry,uint8 depth) external returns(uint256) {
        Grant storage p=grants[parent];
        require(msg.sender == agents[p.agent].owner && agents[agent].owner == msg.sender,"owner");
        require(depth < p.remaining && expiry <= p.expiry && isGrantValid(parent,actions,resources),"parent scope");
        return add(agent,parent,actions,resources,expiry,depth);
    }
    function add(bytes32 agent,uint256 parent,uint8 actions,uint8 resources,uint64 expiry,uint8 depth) private returns(uint256) {
        require(isAgentActive(agent) && actions>0 && actions<=3 && resources>0 && resources<=7,"scope");
        require(expiry > block.timestamp && expiry <= agents[agent].expiry,"expiry");
        grants[++count]=Grant(agent,parent,SafeCast.toUint64(block.timestamp),expiry,actions,resources,depth,false);
        emit Issued(count,agent,parent); return count;
    }
    function revokeGrant(uint256 id) external {
        require(id>0 && id<=count && agents[grants[id].agent].owner==msg.sender,"owner");
        grants[id].revoked=true; emit Revoked(id);
    }
}
